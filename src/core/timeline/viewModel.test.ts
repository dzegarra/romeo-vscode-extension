import { describe, expect, it } from "vitest";
import { PROJECT_SLUGS } from "../../../test/fixtures";
import { listOf } from "../../../test/support/myWorkFixtures";
import { processModelOf, teamBacklogOf } from "../../../test/support/processFixtures";
import { teamOf } from "../../../test/support/teamFixtures";
import type { WorkItem, WorkItemCard } from "../myWork/model";
import { NO_REVIEW_FACTS, known } from "../sidebar/inputs";
import { STATION_NAMES } from "../track/stations";
import { AS_OF, branchFacts, pullRequest, review } from "../sidebar/testing/facts";
import { allCards } from "../../store/sidebarFacts";
import { refAbbrev } from "../cards/refAbbrev";
import { typesByLevel } from "./find";
import { buildSections } from "./sections";
import type { StateUpdate } from "./states";
import type { PullRequestAnswer } from "../answers";
import { buildTimelineModel, historyIds, type PrData, type ViewModelInput } from "./viewModel";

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
    const open = m.sections.find((x) => x.id === "inProgress");
    const done = m.sections.find((x) => x.id === "done");
    expect(open?.title).toBe("PLANNED");
    expect(open?.folded).toBe(false);
    expect(done?.title).toBe("DONE");
    expect(done?.folded).toBe(true);
    for (const r of done?.rows ?? [])
      expect(["Completed", "Removed"]).toContain(
        r.label.ref.kind === "item" ? r.label.ref.state.category : "",
      );
  });

  it("marks InProgress items asleep after asleepAfterDays working days (off at 0)", () => {
    const base = inputOf(slug);
    const cards = allCards(base.list!).filter((c) => c.category === "InProgress");
    if (!cards.length) return;
    const first = cards[0]!;
    const long = new Date(base.now.getTime() - 3 * 86_400_000).toISOString();
    const items = new Map<number, WorkItem>(
      [first, ...first.rows.map((t) => ({ id: t.id }))].map((c) => [
        c.id,
        {
          id: c.id,
          fields: {
            "System.ChangedDate": long,
            "Microsoft.VSTS.Common.StateChangeDate": long,
            "System.CreatedDate": long,
          },
        } as WorkItem,
      ]),
    );
    const off = buildTimelineModel({ ...base, items, asleepAfterDays: 0 });
    expect(off.footer.asleep).toEqual([]);
    const on = buildTimelineModel({ ...base, items, asleepAfterDays: 1 });
    const entry = on.footer.asleep.find((a) => a.id === String(first.id));
    expect(entry?.days).toBeGreaterThanOrEqual(1);
    expect(entry?.ref).toMatchObject({ kind: "item", id: first.id });
    const row = on.sections.flatMap((x) => x.rows).find((r) => r.id === String(first.id));
    expect(row?.spans.some((sp) => sp.asleep)).toBe(true);
    // A recent change of a task keeps the item awake.
    const fresh = new Map(items);
    for (const t of first.rows)
      fresh.set(t.id, {
        id: t.id,
        fields: { "System.ChangedDate": base.now.toISOString() },
      } as WorkItem);
    if (first.rows.length)
      expect(
        buildTimelineModel({
          ...base,
          items: fresh,
          asleepAfterDays: 1,
        }).footer.asleep.some((a) => a.id === String(first.id)),
      ).toBe(false);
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
    for (const r of m.sections.find((x) => x.id === "done")?.rows ?? [])
      expect(r.label.next).toBeUndefined();
    for (const r of m.sections[0]?.rows ?? [])
      expect(Object.values(STATION_NAMES)).not.toContain(r.label.next?.text);
  });

  it("says the branch hint as a notReached next line and carries the cut item track on the hover", () => {
    const rows = buildTimelineModel(inputOf(slug)).sections.flatMap((x) => x.rows);
    const hinted = rows.filter((r) => r.label.hover?.track?.hint);
    expect(hinted.length).toBeGreaterThan(0);
    for (const r of hinted) {
      if (r.label.next?.tone === "notReached") expect(r.label.next.text).toMatch(/^Branch · /);
    }
    for (const r of rows) {
      const t = r.label.hover?.track;
      if (!t) continue;
      expect(t.prs.length).toBeLessThanOrEqual(3);
      expect(t.prs.every((p) => p.status !== "completed")).toBe(true);
    }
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
            "Microsoft.VSTS.Common.StateChangeDate": new Date(
              input.now.getTime() - 86_400_000,
            ).toISOString(),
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
    expect(s.map((x) => x.id)).toEqual(["inProgress", "done"]);
    expect(s[1]?.summary).toBe("3 x · 1 y");
    expect(buildSections([entry("1", false, "a")])[0]?.summary).toBe("1 item");
    expect(buildSections([], { done: false, inProgress: true }).map((x) => x.folded)).toEqual([
      true,
      false,
    ]);
    expect(buildSections([])[0]?.summary).toBe("none");
  });
});

describe("buildSections without grouping", () => {
  const entry = (id: string, closed: boolean) => ({
    row: { id } as never,
    closed,
    needsYou: false,
    state: "s",
  });
  it("keeps finished items in IN PROGRESS in order and leaves DONE out", () => {
    const entries = [entry("1", false), entry("2", true), entry("3", false)];
    const off = buildSections(entries, {}, [], false);
    expect(off.map((s) => s.id)).toEqual(["inProgress"]);
    expect(off[0]?.title).toBe("WORK ITEMS");
    expect(off[0]?.rows.map((r) => r.id)).toEqual(["1", "2", "3"]);
    const on = buildSections(entries, {}, [], true);
    expect(on.map((s) => s.id)).toEqual(["inProgress", "done"]);
    expect(on[0]?.title).toBe("PLANNED");
    expect(on[0]?.rows.map((r) => r.id)).toEqual(["1", "3"]);
  });
});

describe("view options in the model", () => {
  const slug = "agile" as const;
  const allRows = (m: ReturnType<typeof buildTimelineModel>) => m.sections.flatMap((s) => s.rows);
  it("groupCompleted off: no DONE section, every row still drawn", () => {
    const input = inputOf(slug);
    const on = buildTimelineModel(input);
    const off = buildTimelineModel({ ...input, groupCompleted: false });
    expect(off.sections.some((s) => s.id === "done")).toBe(false);
    expect(
      allRows(off)
        .map((r) => r.id)
        .sort(),
    ).toEqual(
      allRows(on)
        .map((r) => r.id)
        .sort(),
    );
    expect(on.view.groupCompleted).toBe(true);
    expect(off.view.groupCompleted).toBe(false);
  });
  it("fills line 1 of the label in normal mode (022 FR-001) and leaves it out in compact", () => {
    const input = inputOf(slug);
    const rows = buildTimelineModel(input).sections.flatMap((s) => s.rows);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      if (r.label.ref.kind !== "item") continue;
      expect(r.label.abbrev).toBe(refAbbrev(r.label.ref.type.name));
      expect(r.label.state).toBe(r.label.ref.state.name);
      expect(r.label.sprintName).toBe(input.teams![0]!.current!.name);
      expect(r.label.pr).toBeUndefined();
    }
    const view = { ...buildTimelineModel(input).view, density: "compact" as const };
    for (const r of buildTimelineModel({ ...input, view }).sections.flatMap((s) => s.rows)) {
      expect(r.label.abbrev).toBeUndefined();
      expect(r.label.sprintName).toBeUndefined();
      expect(r.label.pr).toBeUndefined();
    }
  });

  it("names the group of non-finished items Planned and keeps its id", () => {
    const m = buildTimelineModel(inputOf(slug));
    expect(m.sections.find((x) => x.id === "inProgress")?.title).toBe("PLANNED");
  });

  it("carries the view given, else the defaults with the flags", () => {
    const input = inputOf(slug);
    expect(buildTimelineModel({ ...input, showWeekends: true }).view).toMatchObject({
      showWeekends: true,
      zoom: 100,
    });
    const view = { ...buildTimelineModel(input).view, zoom: 300 };
    expect(buildTimelineModel({ ...input, view }).view.zoom).toBe(300);
  });
});

describe("children of an item (US2)", () => {
  const slug = "agile" as const;
  const DAY = 86_400_000;

  /** An InProgress card with a task linked to a PR, a task without one and a done task. */
  function setup(prOver: Partial<PrData> = {}, answerOver: Partial<PullRequestAnswer> = {}) {
    const input = inputOf(slug);
    const model = input.process;
    const type = model.types.find(
      (t) =>
        t.states.some((s) => s.category === "InProgress") &&
        t.states.some((s) => s.category === "Completed") &&
        t.states.some((s) => s.category === "Proposed"),
    )!;
    const stateOf = (c: string) => type.states.find((s) => s.category === c)!.name;
    const card = allCards(input.list!).find((c) => c.category === "InProgress")!;
    const task = (id: number, c: "Proposed" | "InProgress" | "Completed") => ({
      id,
      title: `Task ${id}`,
      type: type.name,
      state: stateOf(c),
      category: c,
      mine: true,
      depth: 1 as const,
    });
    card.rows = [
      task(9001, "InProgress"),
      task(9002, "InProgress"),
      task(9003, "Proposed"),
      task(9004, "Completed"),
    ];
    card.pullRequestRefs = [{ repoId: "Repo-1", id: 77 }];
    const created = input.now.getTime() - 2 * DAY;
    const data: PrData = {
      answer: {
        pullRequestId: 77,
        repository: { id: "Repo-1", name: "r" },
        status: "active",
        title: "Add the thing",
        createdBy: { id: "me", displayName: "Me" },
        creationDate: new Date(created).toISOString(),
        sourceRefName: "refs/heads/a",
        targetRefName: "refs/heads/main",
        ...answerOver,
      },
      workItemIds: [9001],
      threads: [],
      ...prOver,
    };
    const dated = (id: number, changed: number, createdAt: number) =>
      [
        id,
        {
          id,
          fields: {
            "Microsoft.VSTS.Common.StateChangeDate": new Date(changed).toISOString(),
            "System.CreatedDate": new Date(createdAt).toISOString(),
          },
        },
      ] as const;
    const t0 = input.now.getTime();
    input.items = new Map([
      dated(card.id, t0 - 3 * DAY, t0 - 4 * DAY),
      dated(9001, t0 - 3 * DAY, t0 - 4 * DAY),
      dated(9002, t0 - 3 * DAY, t0 - 4 * DAY),
      dated(9003, t0 - 1 * DAY, t0 - 2 * DAY),
      dated(9004, t0 - 1 * DAY, t0 - 4 * DAY),
    ]);
    input.prData = new Map([["repo-1/77", data]]);
    input.meId = "me";
    return {
      input,
      card,
      rowsOf: () =>
        buildTimelineModel(input)
          .sections.flatMap((s) => s.rows)
          .find((r) => r.id === String(card.id))!,
    };
  }

  it("lists the PRs first, then the tasks without a PR; the linked task goes through its PR row", () => {
    const { input, card } = setup();
    input.expanded = new Map([[String(card.id), true]]);
    const row = buildTimelineModel(input)
      .sections.flatMap((s) => s.rows)
      .find((r) => r.id === String(card.id))!;
    expect(row.expandable).toBe(true);
    expect(row.children?.map((c) => c.id)).toEqual(["p77", "t9002", "t9003", "t9004"]);
    const [pr, running, todo, done] = row.children!;
    expect(pr).toMatchObject({
      kind: "pr",
      label: { subtitle: "Task 9001", title: "Add the thing" },
    });
    expect(pr?.label.linkedRef).toMatchObject({ kind: "item", id: 9001 });
    expect(pr?.label.ref).toMatchObject({
      kind: "pr",
      id: 77,
      prState: "active",
    });
    expect(pr?.label).toMatchObject({
      abbrev: refAbbrev(pr?.label.linkedRef?.kind === "item" ? pr.label.linkedRef.type.name : ""),
      pr: { id: 77, abbrev: "PR" },
      state: "Active",
    });
    expect(pr?.label.sprintName).toBeTruthy();
    input.view = { ...buildTimelineModel(input).view, density: "compact" };
    const compact = buildTimelineModel(input)
      .sections.flatMap((s) => s.rows)
      .find((r) => r.id === String(card.id))!.children![0]!;
    expect(compact.label.pr).toBeUndefined();
    expect(compact.label.abbrev).toBeUndefined();
    expect(pr?.spans.length).toBeGreaterThan(0);
    expect(running?.action).toEqual({
      kind: "createPr",
      label: "Create pull request",
      key: "9002",
    });
    expect(running?.spans.some((s) => s.label === "Started" || s.label === "Not started")).toBe(
      true,
    );
    expect(todo?.action).toBeUndefined();
    expect(todo?.spans.every((s) => s.notStarted !== undefined)).toBe(true);
    expect(done?.action).toBeUndefined();
    expect(done?.marks.map((m) => m.kind)).toEqual(["finish"]);
  });

  it("keeps the children out until the row is expanded; the user's choice wins", () => {
    const { input, card, rowsOf } = setup();
    expect(rowsOf().children).toBeUndefined();
    expect(rowsOf().expanded).toBe(false);
    input.expanded = new Map([[String(card.id), true]]);
    expect(rowsOf().children?.length).toBeGreaterThan(0);
  });

  it("auto-expands a row whose PR needs the user, and counts it in the section summary", () => {
    const { input, card, rowsOf } = setup({
      status: { ci: "failed", conflicts: false, changesRequested: false },
    });
    const row = rowsOf();
    expect(row.expanded).toBe(true);
    expect(row.children?.[0]?.label.ref).toMatchObject({
      kind: "pr",
      needsYou: "CI failed",
    });
    expect(buildTimelineModel(input).sections[0]?.summary).toContain("need");
    input.expanded = new Map([[String(card.id), false]]);
    expect(rowsOf().children).toBeUndefined();
  });

  it("does not draw an abandoned PR, and shows its task as a plain task", () => {
    const { input, card } = setup({}, { status: "abandoned" });
    input.expanded = new Map([[String(card.id), true]]);
    const row = buildTimelineModel(input)
      .sections.flatMap((s) => s.rows)
      .find((r) => r.id === String(card.id))!;
    expect(row.children?.map((c) => c.id)).toEqual(["t9001", "t9002", "t9003", "t9004"]);
  });

  it("shows a merged PR with no side text", () => {
    const { input, card } = setup(
      {},
      {
        status: "completed",
        closedDate: new Date(Date.UTC(2026, 10, 18)).toISOString(),
      },
    );
    input.expanded = new Map([[String(card.id), true]]);
    const pr = buildTimelineModel(input)
      .sections.flatMap((s) => s.rows)
      .find((r) => r.id === String(card.id))!.children![0]!;
    expect(pr.label.ref).toMatchObject({ prState: "merged" });
    expect(pr.side).toBeUndefined();
  });

  it("is busy while the PR is not read and says so when the read failed", () => {
    const { input, card } = setup();
    input.expanded = new Map([[String(card.id), true]]);
    const pr = () =>
      buildTimelineModel(input)
        .sections.flatMap((s) => s.rows)
        .find((r) => r.id === String(card.id))!.children![0]!;
    input.prData = new Map();
    expect(pr()).toMatchObject({ kind: "pr", busy: true, spans: [] });
    input.prData = new Map([["repo-1/77", { failed: true }]]);
    expect(pr().error).toBe("History could not be read");
    expect(pr().busy).toBeUndefined();
  });

  it("draws the item's InProgress state as a dashed 'In review' span after a PR was published", () => {
    const { input, rowsOf } = setup();
    const row = rowsOf();
    expect(row.spans.some((s) => s.label === "In review" && s.dashed)).toBe(true);
    input.prData = new Map([
      [
        "repo-1/77",
        {
          ...input.prData!.get("repo-1/77")!,
          answer: { ...input.prData!.get("repo-1/77")!.answer!, isDraft: true },
        },
      ],
    ]);
    expect(rowsOf().spans.some((s) => s.label === "In review")).toBe(false);
  });
});

describe("WAITING FOR REVIEW (US3)", () => {
  const sectionOf = (input: ViewModelInput) =>
    buildTimelineModel(input).sections.find((x) => x.id === "waiting")!;
  const withReviews = (input: ViewModelInput): ViewModelInput => {
    const one = review({
      order: 1,
      pr: pullRequest({
        id: 52,
        key: "repo-9/52",
        repoId: "repo-9",
        mine: false,
        author: "User 2",
        title: "Retry webhooks",
      }),
      publishedAt: new Date(input.now.getTime() - 2 * 86_400_000).toISOString(),
    });
    const two = review({
      order: 0,
      pr: pullRequest({
        id: 51,
        key: "repo-9/51",
        repoId: "repo-9",
        mine: false,
        author: "User 3",
        title: "Fix the CSV",
        isDraft: true,
      }),
      publishedAt: new Date(input.now.getTime() - 86_400_000).toISOString(),
    });
    return { ...input, reviews: { waiting: known([one, two], AS_OF) } };
  };

  it("sits between IN PROGRESS and DONE, open, with one row per review in 009's order", () => {
    const input = withReviews(inputOf("agile"));
    const m = buildTimelineModel(input);
    expect(m.sections.map((x) => x.id)).toEqual(["inProgress", "waiting", "done"]);
    const w = sectionOf(input);
    expect(w).toMatchObject({
      title: "WAITING FOR REVIEW",
      summary: "2 waiting",
      folded: false,
    });
    expect(w.rows.map((r) => r.id)).toEqual(["rrepo-9/51", "rrepo-9/52"]);
    const row = w.rows[1]!;
    expect(row).toMatchObject({
      kind: "review",
      expandable: false,
      marks: [],
    });
    expect(row.action).toBeUndefined();
    expect(row.note?.tone).toMatch(/fresh|soon|overdue/);
    expect(row.label.ref).toMatchObject({
      kind: "pr",
      id: 52,
      prState: "active",
      needsYou: "Waiting for your review",
    });
    expect(row.label.title).toBe("Retry webhooks");
    expect(row.label.meta).toMatch(/^User 2 · published [A-Z][a-z] \d+$/);
    expect(w.rows[0]!.label.ref).toMatchObject({ prState: "draft" });
  });

  it("draws one bar from the publication to now", () => {
    const input = withReviews(inputOf("agile"));
    const axis = buildTimelineModel(input).axis!;
    const [span] = sectionOf(input).rows[1]!.spans;
    expect(span).toMatchObject({
      kind: "phase",
      waiting: true,
      label: "Waiting for your vote",
    });
    expect(span!.to).toBeCloseTo(axis.now!, 5);
    expect(span!.to - span!.from).toBeCloseTo(2, 0);
  });

  it("leaves the optional reviews out unless includeOptional is on (022 FR-015)", () => {
    const input = withReviews(inputOf("agile"));
    const waiting = input.reviews!.waiting;
    if (waiting.status !== "known") throw new Error("known expected");
    const mixed = {
      ...input,
      reviews: {
        waiting: known(
          waiting.value.map((f) => (f.pr.id === 51 ? { ...f, required: false } : f)),
          AS_OF,
        ),
      },
    };
    expect(sectionOf(mixed).rows.map((r) => r.id)).toEqual(["rrepo-9/52"]);
    expect(sectionOf({ ...mixed, includeOptional: true }).rows.map((r) => r.id)).toEqual([
      "rrepo-9/51",
      "rrepo-9/52",
    ]);
  });

  it("is not shown when nothing waits or the queue is not known", () => {
    const sectionIds = (i: ViewModelInput) => buildTimelineModel(i).sections.map((x) => x.id);
    const input = inputOf("agile");
    expect(sectionIds(input)).not.toContain("waiting");
    expect(sectionIds({ ...input, reviews: NO_REVIEW_FACTS })).not.toContain("waiting");
    expect(sectionIds({ ...input, reviews: { waiting: known([], AS_OF) } })).not.toContain(
      "waiting",
    );
  });

  it("lets the user's fold win", () => {
    const input = withReviews(inputOf("agile"));
    expect(sectionOf({ ...input, folded: { waiting: true } }).folded).toBe(true);
  });
});

describe("the sprint of a row label", () => {
  const rowsOf = (input: ViewModelInput) =>
    buildTimelineModel(input).sections.flatMap((s) => s.rows);

  it("is left out while one iteration is drawn", () => {
    const rows = rowsOf(inputOf("agile"));
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.label.sprint).toBeUndefined();
  });

  it("is set on every item row when two iterations are drawn", () => {
    const base = inputOf("agile");
    const team = base.teams![0]!;
    const other = team.sprints.find((s) => s.id !== team.current!.id && s.start && s.finish)!;
    const rows = rowsOf({ ...base, chosenIds: [team.current!.id, other.id] });
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows)
      expect(r.label.sprint).toMatchObject({ name: team.current!.name, status: "current" });
  });
});

describe("filter values of the rows, from two projects (062/FR-003)", () => {
  const inputs = (["scrum", "agile"] as const).map((slug) => inputOf(slug));
  const [first, second] = inputs;
  const tagged = (input: ViewModelInput, tag: string): ViewModelInput["list"] => ({
    groups: input.list!.groups.map((g) => {
      const tag_ = (cards: readonly WorkItemCard[]) =>
        cards.map((c) => ({
          ...c,
          tags: [tag],
          rows: c.rows.map((t) => ({ ...t, tags: [`${tag} task`] })),
        }));
      return {
        ...g,
        cards: { open: tag_(g.cards.open), closed: tag_(g.cards.closed) },
        other: { open: tag_(g.other.open), closed: tag_(g.other.closed) },
      };
    }),
  });
  const backlogs = new Map([
    ["a", teamBacklogOf("scrum")],
    ["b", teamBacklogOf("agile")],
  ]);

  it("puts each project's tags on its item and Task rows and orders the types by level", () => {
    for (const [input, tag] of [
      [first!, "one"],
      [second!, "two"],
    ] as const) {
      const cards = allCards(input.list!);
      const model = buildTimelineModel({
        ...input,
        list: tagged(input, tag)!,
        expanded: new Map(cards.map((c) => [String(c.id), true])),
        backlogs,
      });
      const rows = model.sections.flatMap((s) => s.rows);
      expect(rows.length).toBeGreaterThan(0);
      for (const r of rows) {
        expect(r.values).toEqual({ tags: [tag] });
        for (const child of r.children ?? [])
          if (child.label.ref.kind === "item" || child.label.linkedRef)
            expect(child.values).toEqual({ tags: [`${tag} task`] });
      }
      expect(model.typeOrder).toEqual(typesByLevel(backlogs.values()));
    }
  });

  it("keeps the values of the closed rows", () => {
    const input = inputs[0]!;
    const model = buildTimelineModel({
      ...input,
      list: tagged(input, "one")!,
      expanded: new Map(allCards(input.list!).map((c) => [String(c.id), false])),
    });
    const inside = model.sections.flatMap((s) => s.rows.flatMap((r) => r.inside ?? []));
    for (const child of inside)
      if (child.label.ref.kind === "item") expect(child.values?.tags).toEqual(["one task"]);
    expect(model.typeOrder).toBeUndefined();
  });
});
