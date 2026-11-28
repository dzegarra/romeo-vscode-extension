import { describe, expect, it } from "vitest";
import { PROJECT_SLUGS } from "../../../test/fixtures";
import { listOf } from "../../../test/support/myWorkFixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import { teamOf } from "../../../test/support/teamFixtures";
import type { WorkItem, WorkItemCard } from "../myWork/model";
import { known } from "../sidebar/inputs";
import { STATION_NAMES } from "../sidebar/track";
import { AS_OF, branchFacts } from "../sidebar/testing/facts";
import { allCards } from "../../store/sidebarFacts";
import { buildSections } from "./sections";
import type { StateUpdate } from "./states";
import { buildTimelineModel, historyIds, type ViewModelInput } from "./viewModel";

const SLUGS = PROJECT_SLUGS.filter((s) => ["basic", "agile", "scrum", "cmmi"].includes(s));

function inputOf(slug: (typeof SLUGS)[number], over: Partial<ViewModelInput> = {}): ViewModelInput {
  const team = teamOf(slug);
  const list = listOf(slug);
  const s = team.current!;
  // The middle of the current sprint, at noon.
  const start = Date.parse(`${s.start}T12:00:00`);
  const now = new Date(start + 3 * 86_400_000);
  const items = new Map<number, WorkItem>();
  return {
    list,
    items,
    process: processModelOf(slug),
    teams: [team],
    updates: new Map(),
    branches: branchFacts(),
    now,
    ...over,
  };
}

describe.each(SLUGS)("buildTimelineModel on %s", (slug) => {
  it("has one row per card of 004, open under IN PROGRESS and closed under DONE", () => {
    const input = inputOf(slug);
    const m = buildTimelineModel(input);
    const cards = allCards(input.list!);
    expect(m.state).toBe(cards.length ? "ready" : "empty");
    const ids = m.sections.flatMap((s) => s.rows.map((r) => Number(r.id))).sort((a, b) => a - b);
    expect(ids).toEqual([...new Set(cards.map((c) => c.id))].sort((a, b) => a - b));
    const [open, done] = m.sections;
    expect(open?.title).toBe("IN PROGRESS");
    expect(open?.folded).toBe(false);
    expect(done?.title).toBe("DONE");
    expect(done?.folded).toBe(true);
    for (const r of done?.rows ?? [])
      expect(["Completed", "Removed"]).toContain(
        r.label.ref.kind === "item" ? r.label.ref.state.category : "",
      );
  });

  it("builds the axis, the picker and the row labels from the data", () => {
    const m = buildTimelineModel(inputOf(slug));
    expect(m.axis?.days.length).toBeGreaterThan(5);
    expect(m.iterations.filter((i) => i.chosen)).toHaveLength(1);
    expect(m.iterations.find((i) => i.chosen)?.current).toBe(true);
    for (const r of m.sections.flatMap((s) => s.rows)) {
      expect(r.label.title).not.toBe("");
      expect(r.label.state).toBeTruthy();
      expect(r.label.team).toBeUndefined();
      if (r.label.next) expect(r.label.next.text).not.toBe("");
    }
  });

  it("never gives a next step to a closed item, nor a bare station name", () => {
    const m = buildTimelineModel(inputOf(slug));
    for (const r of m.sections[1]?.rows ?? []) expect(r.label.next).toBeUndefined();
    for (const r of m.sections[0]?.rows ?? [])
      expect(Object.values(STATION_NAMES)).not.toContain(r.label.next?.text);
  });

  it("draws an approximate bar from the state change date while the history is unread", () => {
    const input = inputOf(slug);
    const card = allCards(input.list!).find((c) => c.category === "InProgress");
    if (!card) return;
    input.items = new Map([
      [
        card.id,
        {
          id: card.id,
          fields: {
            "System.StateChangeDate": new Date(input.now.getTime() - 86_400_000).toISOString(),
          },
        },
      ],
    ]);
    const row = buildTimelineModel(input)
      .sections.flatMap((s) => s.rows)
      .find((r) => r.id === String(card.id))!;
    expect(row.spans.length).toBeGreaterThan(0);
    expect(row.spans.every((s) => s.approximate)).toBe(true);
  });

  it("uses the history when it is read", () => {
    const input = inputOf(slug);
    const card = allCards(input.list!).find((c) => c.category === "InProgress");
    if (!card) return;
    const updates: StateUpdate[] = [
      {
        rev: 1,
        revisedDate: new Date(input.now.getTime() - 2 * 86_400_000).toISOString(),
        fields: { "System.State": { newValue: card.state } },
      },
    ];
    input.updates = new Map([[card.id, updates]]);
    const row = buildTimelineModel(input)
      .sections.flatMap((s) => s.rows)
      .find((r) => r.id === String(card.id))!;
    expect(row.spans.some((s) => s.approximate)).toBe(false);
    expect(historyIds(input)).not.toContain(card.id);
  });

  it("marks a linked branch checked out in this window", () => {
    const input = inputOf(slug);
    const card = allCards(input.list!)[0] as WorkItemCard;
    card.branchRefs = [{ repoId: "Repo-1", branch: "feature/x" }];
    input.branches = branchFacts({
      current: known({ repoId: "repo-1", branch: "feature/x" }, AS_OF),
    });
    const rows = buildTimelineModel(input).sections.flatMap((s) => s.rows);
    expect(rows.find((r) => r.id === String(card.id))?.label.here).toBe(true);
    expect(rows.filter((r) => r.label.here)).toHaveLength(1);
  });

  it("is loading without the list, noDates without a dated iteration, empty without items", () => {
    expect(buildTimelineModel(inputOf(slug, { list: undefined })).state).toBe("loading");
    expect(buildTimelineModel(inputOf(slug, { chosenIds: ["none"] })).state).toBe("noDates");
    const input = inputOf(slug);
    input.list = {
      groups: input.list!.groups.map((g) => ({
        ...g,
        cards: { open: [], closed: [] },
        other: { open: [], closed: [] },
      })),
    };
    const m = buildTimelineModel(input);
    expect(m.state).toBe("empty");
    expect(m.axis).toBeDefined();
  });

  it("says what loads in the footer and lists the ids to read", () => {
    const input = inputOf(slug);
    const ids = historyIds(input);
    expect(ids.length).toBe(new Set(allCards(input.list!).map((c) => c.id)).size);
    input.pending = new Set(ids.slice(0, 2));
    const m = buildTimelineModel(input);
    if (ids.length >= 2) expect(m.footer.loading).toBe("Loading the state history of 2 work items");
    expect(buildTimelineModel(inputOf(slug)).footer.loading).toBe("");
  });

  it("names the team in the label when two teams are drawn", () => {
    const input = inputOf(slug);
    const other = { ...teamOf(slug), id: "other-team", name: "Second team" };
    input.teams = [teamOf(slug), other];
    const rows = buildTimelineModel(input).sections.flatMap((s) => s.rows);
    if (rows.length) expect(rows.every((r) => r.label.team)).toBe(true);
  });
});

describe("buildSections", () => {
  const entry = (id: string, closed: boolean, state: string, needsYou = false) => ({
    row: { id } as never,
    closed,
    needsYou,
    state,
  });
  it("summarises open and closed sections and honours the user's folds", () => {
    const s = buildSections([
      entry("1", false, "a", true),
      entry("2", false, "a", true),
      entry("3", false, "a"),
      entry("4", false, "a"),
      entry("5", true, "x"),
      entry("6", true, "x"),
      entry("7", true, "x"),
      entry("8", true, "y"),
    ]);
    expect(s[0]?.summary).toBe("4 items · 2 need you");
    expect(s[1]?.summary).toBe("3 x · 1 y");
    expect(buildSections([entry("1", false, "a")])[0]?.summary).toBe("1 item");
    expect(buildSections([], { done: false, inProgress: true }).map((x) => x.folded)).toEqual([
      true,
      false,
    ]);
    expect(buildSections([])[0]?.summary).toBe("none");
  });
});
