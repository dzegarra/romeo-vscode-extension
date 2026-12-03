import { describe, expect, it } from "vitest";
import { PROJECT_SLUGS, loadFixture, type ProjectSlug } from "../../../test/fixtures";
import { listOf } from "../../../test/support/myWorkFixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import { teamOf } from "../../../test/support/teamFixtures";
import { PEOPLE, USER, worldOf, type World } from "../../../test/support/teamWorkFixtures";
import { allCards } from "../../store/sidebarFacts";
import { classify } from "../process/stateCategory";
import type { PullRequestAnswer } from "../answers";
import type { WorkItem } from "../myWork/model";
import { branchFacts } from "../sidebar/testing/facts";
import { prKeyOf } from "../team/pullRequests";
import type { Team } from "../sprints/model";
import type { PersonWork, TeamSnapshot, WaitingPr } from "../team/snapshot";
import {
  personFold,
  teamHistoryIds,
  teamsOfPerson,
  waitedOnBy,
  withPersonFolded,
  withPersonSection,
  type Folds,
  type PrHistoryOf,
} from "./teamSections";
import type { StateUpdate } from "./states";
import type { PersonSection, TimelineModel, TimelineRow } from "./types";
import { buildTimelineModel, type ViewModelInput } from "./viewModel";

const SLUGS = PROJECT_SLUGS.filter((s) => ["basic", "agile", "scrum", "cmmi"].includes(s));
const BASE = loadFixture<{ value: PullRequestAnswer[] }>(
  "agile/pullRequests/playground/pullrequests-all.json",
).value[0]!;
const HOUR = 3_600_000;
const YOU = { id: USER.id, name: "User 1" };

/** The snapshot the data layer would give for this world: every person's items, read. */
function snapshotOf(
  w: World,
  over: Partial<TeamSnapshot> = {},
  people: readonly (typeof PEOPLE)[number][] = PEOPLE,
): TeamSnapshot {
  const items = new Map<number, WorkItem>(w.all as unknown as Map<number, WorkItem>);
  const work: PersonWork[] = people.map((person) => ({
    person,
    itemIds: w.requirement.filter((id) => w.owner.get(id)?.id === person.id),
    waiting: [],
  }));
  return {
    state: "ready",
    people: work,
    items,
    pullRequests: new Map(),
    ci: new Map(),
    context: w.ctx,
    ...over,
  };
}

function inputOf(slug: ProjectSlug, over: Partial<ViewModelInput> = {}): ViewModelInput {
  const team = teamOf(slug);
  const list = listOf(slug);
  const now = new Date(Date.parse(`${team.current!.start}T12:00:00`) + 3 * 86_400_000);
  return {
    list,
    items: new Map<number, WorkItem>(),
    process: processModelOf(slug),
    teams: [team],
    updates: new Map(),
    branches: branchFacts(),
    now,
    meId: USER.id,
    ...over,
  };
}

const teamInput = (snapshot: TeamSnapshot) => ({
  scope: "team" as const,
  snapshot,
  user: YOU,
});

const rowsOf = (s: PersonSection): TimelineRow[] => s.sections.flatMap((x) => x.rows);
const everyRow = (rows: readonly TimelineRow[]): TimelineRow[] =>
  rows.flatMap((r) => [r, ...everyRow(r.children ?? [])]);

describe("Mine's model does not change (015 T022)", () => {
  it.each(SLUGS)("on %s: the team input in Mine, or none, gives the same model", (slug) => {
    const w = worldOf(slug);
    const plain = buildTimelineModel(inputOf(slug));
    const mine = buildTimelineModel({
      ...inputOf(slug),
      team: { scope: "mine", snapshot: snapshotOf(w), user: YOU },
    });
    expect(JSON.stringify(mine)).toBe(JSON.stringify(plain));
    expect(mine.personSections).toEqual([]);
    expect(mine.scope).toBe("mine");
  });

  it.each(SLUGS)("on %s: in Whole team, 014's own sections are the same as Mine's", (slug) => {
    const w = worldOf(slug);
    const mine = buildTimelineModel(inputOf(slug));
    const team = buildTimelineModel({
      ...inputOf(slug),
      team: teamInput(snapshotOf(w)),
    });
    expect(JSON.stringify(team.sections)).toBe(JSON.stringify(mine.sections));
    expect(JSON.stringify(team.axis)).toBe(JSON.stringify(mine.axis));
    expect(team.iterations).toEqual(mine.iterations);
    expect(team.state).toBe(mine.state);
    expect(team.scope).toBe("team");
    // "You" is 014's view, the very same sections.
    expect(team.personSections[0]).toMatchObject({
      you: true,
      id: YOU.id,
      name: YOU.name,
    });
    expect(JSON.stringify(team.personSections[0]!.sections)).toBe(JSON.stringify(mine.sections));
  });
});

describe.each(SLUGS)("the person sections on %s", (slug) => {
  const w = worldOf(slug);
  const model = (over: Partial<ViewModelInput> = {}, snap = snapshotOf(w)): TimelineModel =>
    buildTimelineModel({ ...inputOf(slug), team: teamInput(snap), ...over });

  it("has You first, then everybody by name, also people without items", () => {
    const extra = [
      { id: "z", name: "Zed Nobody" },
      { id: "a", name: "Abe Nobody" },
    ];
    const snap = snapshotOf(w, {}, [...PEOPLE, ...extra]);
    const names = model({}, snap).personSections.map((s) => s.name);
    expect(names).toEqual([YOU.name, "Abe Nobody", ...PEOPLE.map((p) => p.name), "Zed Nobody"]);
    const none = model({}, snap).personSections.find((s) => s.id === "z")!;
    expect(rowsOf(none)).toEqual([]);
    expect(none.you).toBe(false);
  });

  const removed = (id: number): boolean => {
    const f = w.all.get(id)!.fields;
    return (
      classify(
        processModelOf(slug),
        String(f["System.WorkItemType"]),
        String(f["System.State"]),
      ) === "Removed"
    );
  };

  it("gives each person exactly their items, IN PROGRESS and DONE as in Mine", () => {
    const m = model();
    for (const p of PEOPLE) {
      const s = m.personSections.find((x) => x.id === p.id)!;
      const expected = w.requirement
        .filter((id) => w.owner.get(id)?.id === p.id)
        .filter((id) => !removed(id))
        .map((id) => `${p.id}/${id}`)
        .sort();
      expect(
        rowsOf(s)
          .map((r) => r.id)
          .sort(),
      ).toEqual(expected);
      expect(s.sections.map((x) => x.id)).not.toContain("waiting");
      // No item: no heading, the page says "No work item in these iterations".
      if (expected.length === 0) {
        expect(s.sections).toEqual([]);
        continue;
      }
      const open = s.sections.find((x) => x.id === "inProgress");
      expect(open?.title).toBe("PLANNED");
      const done = s.sections.find((x) => x.id === "done");
      expect(done?.folded).toBe(true);
      for (const r of done?.rows ?? [])
        expect(["Completed", "Removed"]).toContain(
          r.label.ref.kind === "item" ? r.label.ref.state.category : "",
        );
    }
  });

  it("keeps finished items in one list when grouping is off, as in Mine", () => {
    const m = model({ groupCompleted: false });
    for (const s of m.personSections.slice(1))
      expect(s.sections.map((x) => x.id)).toEqual(rowsOf(s).length ? ["inProgress"] : []);
  });

  it("draws read-only rows: no action, no next step, no branch, collapsed, not alarming", () => {
    const m = model();
    for (const s of m.personSections.slice(1)) {
      for (const r of everyRow(rowsOf(s))) {
        expect(r.readOnly).toBe(true);
        expect(r.action).toBeUndefined();
        expect(r.label.next).toBeUndefined();
        expect(r.label.here).toBeUndefined();
        if (r.label.ref.kind === "pr") expect(r.label.ref.needsYou).toBeUndefined();
      }
      for (const r of rowsOf(s)) {
        if (r.expandable) {
          expect(r.expanded).toBe(false);
          expect(r.children).toBeUndefined();
        }
      }
    }
    // And "You" keeps the user's own buttons and open-by-need rule.
    expect(everyRow(rowsOf(m.personSections[0]!)).some((r) => r.readOnly)).toBe(false);
  });

  it("opens a row the user opened, with read-only children and no button", () => {
    const first = PEOPLE.map((p) => ({
      p,
      id: w.requirement.find((id) => w.owner.get(id)?.id === p.id),
    })).find((x) => x.id !== undefined)!;
    const m0 = model();
    const row0 = rowsOf(m0.personSections.find((s) => s.id === first.p.id)!).find(
      (r) => r.id === `${first.p.id}/${first.id}`,
    )!;
    if (!row0.expandable) return;
    const m = model({ expanded: new Map([[row0.id, true]]) });
    const row = rowsOf(m.personSections.find((s) => s.id === first.p.id)!).find(
      (r) => r.id === row0.id,
    )!;
    expect(row.expanded).toBe(true);
    expect(row.children?.length).toBeGreaterThan(0);
    for (const c of row.children ?? []) {
      expect(c.readOnly).toBe(true);
      expect(c.action).toBeUndefined();
    }
  });

  it("never collides with the user's row ids", () => {
    const m = model();
    const ids = m.personSections.flatMap((s) => everyRow(rowsOf(s)).map((r) => r.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("starts the bar from the state change date, approximately: their history is not read", () => {
    const m = model();
    for (const s of m.personSections.slice(1))
      for (const r of rowsOf(s))
        for (const sp of r.spans.filter((x) => x.kind === "state"))
          expect(sp.approximate).toBe(true);
  });

  it("FR-018: draws no Removed item, in Whole team", () => {
    const m = model();
    for (const p of m.personSections)
      for (const r of rowsOf(p))
        expect(r.label.ref.kind === "item" ? r.label.ref.state.category : "").not.toBe("Removed");
  });

  it("FR-020: an item of another person gets its state bars from the history read", () => {
    const done = w.requirement.find((id) => {
      const f = w.all.get(id)!.fields;
      return (
        classify(
          processModelOf(slug),
          String(f["System.WorkItemType"]),
          String(f["System.State"]),
        ) === "Completed"
      );
    });
    if (done === undefined) return;
    const f = w.all.get(done)!.fields;
    const start = inputOf(slug).now.getTime() - 3 * 86_400_000;
    const proposed = processModelOf(slug)
      .types.find((t) => t.name === f["System.WorkItemType"])!
      .states.find((x) => x.category === "InProgress");
    if (!proposed) return;
    const stamp = (ms: number) => new Date(ms).toISOString();
    const updates: StateUpdate[] = [
      {
        rev: 1,
        revisedDate: stamp(start),
        fields: { "System.State": { newValue: proposed.name } },
      },
      {
        rev: 2,
        revisedDate: stamp(start + 2 * 86_400_000),
        fields: { "System.State": { newValue: String(f["System.State"]) } },
      },
    ];
    const owner = w.owner.get(done)!;
    const row = (stateUpdates?: (id: number) => readonly StateUpdate[] | undefined) =>
      rowsOf(
        buildTimelineModel({
          ...inputOf(slug),
          team: { ...teamInput(snapshotOf(w)), ...(stateUpdates ? { stateUpdates } : {}) },
        }).personSections.find((x) => x.id === owner.id)!,
      ).find((r) => r.id === `${owner.id}/${done}`)!;
    const withHistory = row((id) => (id === done ? updates : undefined));
    expect(withHistory.spans.some((sp) => sp.kind === "state" && !sp.approximate)).toBe(true);
    expect(withHistory.marks.some((mk) => mk.kind === "finish")).toBe(true);
    expect(row().spans.filter((sp) => sp.kind === "state")).toEqual([]);
  });

  it("FR-020: asks the history of the Done items of the people not yet held, no other", () => {
    const input = {
      ...inputOf(slug),
      team: { ...teamInput(snapshotOf(w)), stateUpdates: () => undefined },
    };
    const ids = teamHistoryIds(input);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      const f = w.all.get(id)!.fields;
      const cat = classify(
        processModelOf(slug),
        String(f["System.WorkItemType"]),
        String(f["System.State"]),
      );
      expect(cat).toBe("Completed");
    }
    const held = { ...input, team: { ...input.team, stateUpdates: () => [] as StateUpdate[] } };
    expect(teamHistoryIds(held)).toEqual([]);
    expect(teamHistoryIds({ ...inputOf(slug), team: teamInput(snapshotOf(w)) })).toEqual([]);
  });

  it("is only You while nobody is chosen", () => {
    const m = model({}, { ...snapshotOf(w), state: "idle", people: [], chosen: false });
    expect(m.personSections.map((s) => s.id)).toEqual([YOU.id]);
    expect(m.footer.team).toMatchObject({ state: "idle", nobody: true });
  });
});

describe("folds (romeo-azdo.timeline.folds)", () => {
  it("keeps the shape per person beside 014's three sections, and keeps what it does not know", () => {
    let folds: Folds = { done: false };
    expect(personFold(folds, "p1")).toEqual({});
    folds = withPersonFolded(folds, "p1", true);
    folds = withPersonSection(folds, "p1", "done", false);
    folds = withPersonFolded(folds, "p2", false);
    expect(folds).toEqual({
      done: false,
      people: {
        p1: { folded: true, sections: { done: false } },
        p2: { folded: false },
      },
    });
    expect(personFold(folds, "p1")).toEqual({
      folded: true,
      sections: { done: false },
    });
    // The write helpers of 014 spread what is saved: the people survive.
    expect({ ...folds, inProgress: true }.people?.["p1"]?.folded).toBe(true);
  });

  it("folds a person's header and their own sections, per person", () => {
    const w = worldOf("agile");
    const [a, b] = PEOPLE;
    const folds: Folds = withPersonSection(withPersonFolded({}, a!.id, true), b!.id, "done", false);
    const m = buildTimelineModel({
      ...inputOf("agile"),
      team: teamInput(snapshotOf(w)),
      folded: folds,
    });
    const sec = (id: string) => m.personSections.find((s) => s.id === id)!;
    expect(sec(a!.id).folded).toBe(true);
    expect(sec(b!.id).folded).toBe(false);
    expect(sec(b!.id).sections.find((x) => x.id === "done")?.folded).toBe(false);
    expect(sec(a!.id).sections.find((x) => x.id === "done")?.folded).toBe(true);
    // The user's own folds are not touched by a person's.
    expect(m.personSections[0]!.folded).toBe(false);
  });

  it("does not let 014's section folds of the user reach the others", () => {
    const w = worldOf("agile");
    const m = buildTimelineModel({
      ...inputOf("agile"),
      team: teamInput(snapshotOf(w)),
      folded: { inProgress: true },
    });
    expect(m.sections.find((s) => s.id === "inProgress")?.folded).toBe(true);
    for (const s of m.personSections.slice(1))
      if (rowsOf(s).length)
        expect(s.sections.find((x) => x.id === "inProgress")?.folded).toBe(false);
  });

  it("a person without an item has no section heading, and the state stays ready (the user may have none)", () => {
    const w = worldOf("agile");
    const m = buildTimelineModel({
      ...inputOf("agile"),
      team: teamInput(snapshotOf(w, {}, [...PEOPLE, { id: "nobody", name: "Nobody Here" }])),
    });
    const nobody = m.personSections.find((s) => s.id === "nobody")!;
    expect(nobody.sections).toEqual([]);
    expect(m.state).toBe("ready");
  });
});

describe("PRs of the others' items", () => {
  const prAt = (id: number) => ({
    rel: "ArtifactLink",
    url: `vstfs:///Git/PullRequestId/${BASE.repository.project!.id}%2f${BASE.repository.id}%2f${id}`,
    attributes: { name: "Pull Request" },
  });
  const NOW_BEFORE = (slug: ProjectSlug) =>
    Date.parse(`${teamOf(slug).current!.start}T12:00:00`) + 3 * 86_400_000;
  const pr = (id: number, over: Partial<PullRequestAnswer> = {}): PullRequestAnswer => ({
    ...structuredClone(BASE),
    pullRequestId: id,
    status: "active",
    isDraft: false,
    createdBy: { id: PEOPLE[0]!.id, displayName: PEOPLE[0]!.name },
    creationDate: new Date(NOW_BEFORE("agile") - 5 * HOUR).toISOString(),
    mergeStatus: "succeeded",
    reviewers: [],
    ...over,
  });

  function scenario(prs: PullRequestAnswer[], ci: [number, string][] = []) {
    const w = worldOf("agile");
    for (const item of w.all.values())
      item.relations = (item.relations ?? []).filter(
        (r) => !String(r.url).includes("PullRequestId"),
      );
    const owned = w.requirement.filter((id) => w.owner.get(id)?.id === PEOPLE[0]!.id);
    const id = owned[0]!;
    const target = w.all.get(id)!;
    target.relations = [...(target.relations ?? []), ...prs.map((p) => prAt(p.pullRequestId))];
    const snap = snapshotOf(w, {
      pullRequests: new Map(prs.map((p) => [prKeyOf(p.repository.id, p.pullRequestId), p])),
      ci: new Map(
        ci.map(([n, s]) => [prKeyOf(BASE.repository.id, n), s as "failed"]) as [string, "failed"][],
      ),
    });
    const input = inputOf("agile", {
      team: teamInput(snap),
      expanded: new Map([[`${PEOPLE[0]!.id}/${id}`, true]]),
    });
    const m = buildTimelineModel(input);
    const section = m.personSections.find((s) => s.id === PEOPLE[0]!.id)!;
    const row = rowsOf(section).find((r) => r.id === `${PEOPLE[0]!.id}/${id}`)!;
    return { m, section, row, input, id, w };
  }

  it("draws a PR row read-only, with 'CI failed' and no details", () => {
    const { row } = scenario([pr(701)], [[701, "failed"]]);
    const prRow = row.children!.find((c) => c.kind === "pr")!;
    expect(prRow.readOnly).toBe(true);
    expect(prRow.side).toEqual({ text: "CI failed", tone: "bad" });
    expect(prRow.side?.tooltip).toBeUndefined();
    expect(prRow.action).toBeUndefined();
    expect(prRow.label.ref).toMatchObject({ kind: "pr", id: 701 });
  });

  it("says nothing of CI when it is unknown, or fine", () => {
    for (const ci of [[], [[701, "succeeded"]], [[701, "running"]]] as [number, string][][]) {
      const { row } = scenario([pr(701)], ci);
      expect(row.children!.find((c) => c.kind === "pr")!.side?.text).not.toBe("CI failed");
    }
  });

  it("gives less, silently, for a linked PR that could not be read", () => {
    const { row, w, id } = scenario([pr(701)]);
    expect(row.children!.filter((c) => c.kind === "pr")).toHaveLength(1);
    // Link a second PR the snapshot does not hold.
    w.all.get(id)!.relations!.push(prAt(702));
    const m = buildTimelineModel(
      inputOf("agile", {
        team: teamInput(
          snapshotOf(w, {
            pullRequests: new Map([[prKeyOf(BASE.repository.id, 701), pr(701)]]),
          }),
        ),
        expanded: new Map([[`${PEOPLE[0]!.id}/${id}`, true]]),
      }),
    );
    const again = rowsOf(m.personSections.find((s) => s.id === PEOPLE[0]!.id)!).find(
      (r) => r.id === `${PEOPLE[0]!.id}/${id}`,
    )!;
    expect(again.children!.filter((c) => c.kind === "pr").map((c) => c.id)).toEqual([
      `${PEOPLE[0]!.id}/p701`,
    ]);
    expect(again.children!.some((c) => c.busy)).toBe(false);
    expect(again.error).toBeUndefined();
  });

  it("says what links an item to the user: the review they owe, the work that waits", () => {
    const waiting = pr(703, {
      reviewers: [{ id: USER.id, displayName: "User 1", vote: 0 }],
    });
    const { row, section, input, id } = scenario([waiting]);
    expect(row.linkText).toMatch(/^your review (<1 h|\d+ h)$/);
    expect(row.children!.find((c) => c.kind === "pr")!.linkText).toBe(`${PEOPLE[0]!.name} waits`);
    expect(section.summary).toContain("1 review for you");

    // The user's own item waits on this one.
    const card = allCards(input.list!)[0]!;
    card.waitingFor = [id];
    const m = buildTimelineModel(input);
    const row2 = rowsOf(m.personSections.find((s) => s.id === PEOPLE[0]!.id)!).find(
      (r) => r.id === `${PEOPLE[0]!.id}/${id}`,
    )!;
    expect(row2.linkText).toContain(`your #${card.id} waits on it`);
    expect(m.personSections.find((s) => s.id === PEOPLE[0]!.id)!.summary).toContain(
      `your #${card.id} waits on ${PEOPLE[0]!.name}`,
    );
    expect(waitedOnBy([card]).get(id)).toEqual([card.id]);
  });

  it("makes no 'waiting on reviewers' claim when the active list was not read whole", () => {
    const { w, id } = scenario([pr(704, { reviewers: [{ id: "r1", displayName: "R", vote: 0 }] })]);
    const m = buildTimelineModel(
      inputOf("agile", {
        team: teamInput(
          snapshotOf(w, {
            reviewsKnown: false,
            pullRequests: new Map([
              [
                prKeyOf(BASE.repository.id, 704),
                pr(704, { reviewers: [{ id: "r1", displayName: "R", vote: 0 }] }),
              ],
            ]),
          }),
        ),
        expanded: new Map([[`${PEOPLE[0]!.id}/${id}`, true]]),
      }),
    );
    expect(m.personSections.find((x) => x.id === PEOPLE[0]!.id)!.summary).not.toContain(
      "waiting on reviewers",
    );
  });

  it("says 'waiting on reviewers' only for their own open published PR with a reviewer yet to vote", () => {
    const yes = scenario([pr(704, { reviewers: [{ id: "r1", displayName: "R", vote: 0 }] })]);
    expect(yes.section.summary).toContain("waiting on reviewers");
    for (const over of [
      { reviewers: [{ id: "r1", displayName: "R", vote: 10 }] },
      {
        reviewers: [{ id: "r1", displayName: "R", vote: 0, hasDeclined: true }],
      },
      {
        reviewers: [{ id: "r1", displayName: "R", vote: 0, isContainer: true }],
      },
      { reviewers: [] },
      { isDraft: true, reviewers: [{ id: "r1", displayName: "R", vote: 0 }] },
      {
        createdBy: { id: "someone-else", displayName: "S" },
        reviewers: [{ id: "r1", displayName: "R", vote: 0 }],
      },
    ] as Partial<PullRequestAnswer>[])
      expect(scenario([pr(704, over)]).section.summary).not.toContain("waiting on reviewers");
  });

  it("takes now as an argument: the same PR, a day later, waits longer, and nothing reads the clock", () => {
    const waiting = pr(703, {
      reviewers: [{ id: USER.id, displayName: "User 1", vote: 0 }],
    });
    const { input, id } = scenario([waiting]);
    const textAt = (hours: number): string | undefined => {
      const m = buildTimelineModel({
        ...input,
        now: new Date(input.now.getTime() + hours * HOUR),
      });
      return rowsOf(m.personSections.find((x) => x.id === PEOPLE[0]!.id)!).find(
        (r) => r.id === `${PEOPLE[0]!.id}/${id}`,
      )?.linkText;
    };
    expect(textAt(0)).toBe("your review 5 h");
    expect(textAt(24)).toBe("your review 29 h");
    expect(textAt(24 * 4)).toBe("your review 4 d");
  });

  it("a PR row is busy while its history is read, and its history draws once it is there", () => {
    const base = scenario([pr(710)]);
    const key = prKeyOf(BASE.repository.id, 710);
    const withHistory = (history: PrHistoryOf | undefined) => {
      const input = {
        ...base.input,
        team: { ...base.input.team!, history: () => history },
      };
      const m = buildTimelineModel(input);
      const section = m.personSections.find((s) => s.id === PEOPLE[0]!.id)!;
      return rowsOf(section)
        .find((r) => r.id === `${PEOPLE[0]!.id}/${base.id}`)!
        .children!.find((c) => c.kind === "pr")!;
    };
    expect(key).toContain("710");
    expect(withHistory({ loading: true }).busy).toBe(true);
    expect(withHistory({ threads: [], iterations: [], builds: [] }).busy).toBeUndefined();
    expect(withHistory({ failed: true }).error).toBe("History could not be read");
  });

  it("starts the implementation at the task's activation, else the item's: approximate, no commits", () => {
    const { row } = scenario([pr(705)]);
    const prRow = row.children!.find((c) => c.kind === "pr")!;
    const impl = prRow.spans.filter((s) => s.phase === "implementation");
    for (const s of impl) expect(s.approximate).toBe(true);
  });
});

describe("the footer and the summaries", () => {
  it("names the owners of the asleep items, and says the state of the team data", () => {
    const w = worldOf("agile");
    const old = new Date(Date.parse("2020-01-01T00:00:00Z")).toISOString();
    for (const item of w.all.values()) item.fields["System.ChangedDate"] = old;
    const input = inputOf("agile", {
      asleepAfterDays: 1,
      team: teamInput({
        ...snapshotOf(w),
        state: "loading",
        loading: "Loading the team's work: the work items of 5 people",
      }),
    });
    const m = buildTimelineModel(input);
    const others = m.footer.asleep.filter((a) => a.owner !== "You");
    expect(others.length).toBeGreaterThan(0);
    expect(others.every((a) => PEOPLE.some((p) => p.name === a.owner))).toBe(true);
    expect(m.footer.team).toMatchObject({
      state: "loading",
      loading: "Loading the team's work: the work items of 5 people",
    });
    const person = m.personSections.find((s) => s.id === others[0]!.id.split("/")[0])!;
    expect(person.summary).toMatch(/\d+ asleep/);
    // Mine: no owner, no team line.
    const mine = buildTimelineModel({ ...input, team: undefined });
    expect(mine.footer.team).toBeUndefined();
    expect(mine.footer.asleep.every((a) => a.owner === undefined)).toBe(true);
  });

  it("carries a failed load's error, for the footer's Retry", () => {
    const w = worldOf("agile");
    const m = buildTimelineModel({
      ...inputOf("agile"),
      team: teamInput({ ...snapshotOf(w), state: "failed", error: "boom" }),
    });
    expect(m.footer.team).toMatchObject({
      state: "failed",
      error: "boom",
      nobody: false,
    });
  });

  it("a person whose work could not be read has no section: neither skeleton rows nor 'No work item'", () => {
    const w = worldOf("agile");
    const snap = snapshotOf(w);
    const m = buildTimelineModel({
      ...inputOf("agile"),
      team: teamInput({
        ...snap,
        state: "failed",
        error: "boom",
        people: snap.people.map((p, i) => (i === 0 ? { ...p, itemIds: [] } : p)),
      }),
    });
    const ids = m.personSections.map((s) => s.id);
    expect(ids).not.toContain(snap.people[0]!.person.id);
    expect(ids).toContain(snap.people[1]!.person.id);
    expect(m.personSections.every((s) => s.loading !== true)).toBe(true);
  });

  it("a person with no items is loading while it loads and empty when ready", () => {
    const w = worldOf("agile");
    const snap = snapshotOf(w);
    const people = snap.people.map((p, i) => (i === 0 ? { ...p, itemIds: [] } : p));
    const of = (state: "loading" | "ready") =>
      buildTimelineModel({
        ...inputOf("agile"),
        team: teamInput({ ...snap, state, people }),
      }).personSections.find((s) => s.id === snap.people[0]!.person.id)!;
    expect(of("loading").loading).toBe(true);
    expect(of("ready").loading).toBeUndefined();
  });

  it("says the user's summary like 014: what needs them and what sleeps", () => {
    const w = worldOf("agile");
    const m = buildTimelineModel({
      ...inputOf("agile", { asleepAfterDays: 0 }),
      team: teamInput(snapshotOf(w)),
    });
    expect(m.personSections[0]!.summary).toMatch(/^(\d+ needs? you)?( · )?(\d+ asleep)?$/);
  });
});

describe("WAITING FOR REVIEW per person (015 US3; TIMELINE-58)", () => {
  const ana = PEOPLE[0]!;
  const maya = PEOPLE[4]!;
  const NOW = (slug: ProjectSlug) =>
    Date.parse(`${teamOf(slug).current!.start}T12:00:00`) + 3 * 86_400_000;
  const answer = (id: number, over: Partial<PullRequestAnswer> = {}): PullRequestAnswer => ({
    ...structuredClone(BASE),
    pullRequestId: id,
    title: `Title ${id}`,
    status: "active",
    isDraft: false,
    createdBy: { id: "bob", displayName: "Bob Stone" },
    creationDate: new Date(NOW("agile") - 2 * 86_400_000).toISOString(),
    ...over,
  });
  const wait = (pr: PullRequestAnswer, over: Partial<WaitingPr> = {}): WaitingPr => ({
    key: prKeyOf(pr.repository.id, pr.pullRequestId),
    pr,
    required: false,
    yours: false,
    publishedAt: pr.creationDate,
    ...over,
  });
  /** Ana has the given waiting PRs; Maya has no item at all. */
  function model(waiting: WaitingPr[], over: Partial<ViewModelInput> = {}, ready = true) {
    const w = worldOf("agile");
    const snap = snapshotOf(w, {}, [ana, maya]);
    snap.people[0] = { ...snap.people[0]!, waiting };
    snap.people[1] = { ...snap.people[1]!, itemIds: [], waiting: [] };
    const m = buildTimelineModel({
      ...inputOf("agile", over),
      team: teamInput({
        ...snap,
        ...(ready ? {} : { state: "loading" as const }),
      }),
    });
    const section = m.personSections.find((x) => x.id === ana.id)!;
    return {
      m,
      section,
      waiting: section.sections.find((x) => x.id === "waiting"),
    };
  }

  it("draws one read-only row per PR, from its publication to now, labelled by its author", () => {
    const pub = new Date(NOW("agile") - 30 * HOUR).toISOString();
    const { waiting } = model([wait(answer(501), { publishedAt: pub })]);
    expect(waiting!.title).toBe("WAITING FOR REVIEW");
    expect(waiting!.rows).toHaveLength(1);
    const row = waiting!.rows[0]!;
    expect(row).toMatchObject({
      id: `${ana.id}/r501`,
      kind: "review",
      readOnly: true,
      expandable: false,
    });
    expect(row.action).toBeUndefined();
    expect(row.children).toBeUndefined();
    expect(row.label).toMatchObject({
      ref: { kind: "pr", id: 501 },
      title: "Title 501",
      meta: "Bob Stone",
    });
    expect(row.label.meta).not.toContain("published");
    const span = row.spans[0]!;
    expect(span).toMatchObject({ kind: "phase", waiting: true });
    expect(span.label).toBe("waiting 1 d");
    expect(span.approximate).toBeUndefined();
    const m = model([wait(answer(501), { publishedAt: pub })]).m;
    const nowPos = m.axis!.now!;
    expect(span.to).toBeCloseTo(nowPos, 5);
    expect(span.from).toBeLessThan(span.to);
    expect(row.busy).toBeUndefined();
  });

  it("counts whole days, '<1 d' under one", () => {
    const at = (h: number) => new Date(NOW("agile") - h * HOUR).toISOString();
    const label = (h: number) =>
      model([wait(answer(501), { publishedAt: at(h) })]).waiting!.rows[0]!.spans[0]!.label;
    expect(label(5)).toBe("waiting <1 d");
    expect(label(49)).toBe("waiting 2 d");
  });

  it("says '<author> · required' for a required reviewer, and 'your PR' (in its own tone) for the user's", () => {
    const { waiting } = model([
      wait(answer(501), { required: true }),
      wait(answer(502, { createdBy: { id: USER.id, displayName: "User 1" } }), {
        yours: true,
      }),
      wait(answer(503, { createdBy: { id: USER.id, displayName: "User 1" } }), {
        yours: true,
        required: true,
      }),
    ]);
    expect(waiting!.rows.map((r) => r.label.meta)).toEqual([
      "Bob Stone · required",
      "your PR",
      "your PR · required",
    ]);
    expect(waiting!.rows.map((r) => r.label.metaTone)).toEqual([undefined, "you", "you"]);
  });

  it("is open at first, with its count; absent when empty", () => {
    const { waiting, section } = model([wait(answer(501)), wait(answer(502))]);
    expect(waiting).toMatchObject({ folded: false, summary: "2 waiting" });
    expect(section.sections.map((s) => s.id)).toEqual(["inProgress", "waiting", "done"]);
    const none = model([]);
    expect(none.waiting).toBeUndefined();
    expect(none.section.sections.map((s) => s.id)).toEqual(["inProgress", "done"]);
  });

  it("keeps its fold per person, and the user's folds do not reach it", () => {
    const w = [wait(answer(501))];
    const folded = model(w, {
      folded: withPersonSection({}, ana.id, "waiting", true),
    });
    expect(folded.waiting).toMatchObject({
      folded: true,
      summary: "1 waiting",
    });
    expect(folded.waiting!.rows).toHaveLength(1);
    // Another person's fold of the same section changes nothing here; the user's neither.
    expect(
      model(w, { folded: withPersonSection({}, "someone", "waiting", true) }).waiting!.folded,
    ).toBe(false);
    expect(model(w, { folded: { waiting: true } }).waiting!.folded).toBe(false);
  });

  it("shows it for a person without any work item, under 'No work item'", () => {
    const w = worldOf("agile");
    const snap = snapshotOf(w, {}, [maya]);
    snap.people[0] = {
      ...snap.people[0]!,
      itemIds: [],
      waiting: [wait(answer(601))],
    };
    const m = buildTimelineModel({
      ...inputOf("agile"),
      team: teamInput(snap),
    });
    const s = m.personSections.find((x) => x.id === maya.id)!;
    expect(s.sections.map((x) => x.id)).toEqual(["waiting"]);
    expect(s.loading).toBeUndefined();
  });

  it("draws a row whose publication is still read from its creation, faded and busy", () => {
    const { waiting } = model([wait(answer(501), { loading: true })]);
    const row = waiting!.rows[0]!;
    expect(row.busy).toBe(true);
    expect(row.spans[0]!.approximate).toBe(true);
    expect(row.spans[0]!.label).toBe("waiting");
    expect(row.readOnly).toBe(true);
  });

  it("is absent when the axis does not contain today", () => {
    const later = new Date(NOW("agile") + 40 * 86_400_000);
    const m = model([wait(answer(501))], { now: later });
    expect(m.m.axis!.now).toBeUndefined();
    expect(m.waiting).toBeUndefined();
    expect(m.section.summary).not.toContain("wait for");
  });

  it("counts the PRs in the section's summary", () => {
    expect(model([wait(answer(501))]).section.summary).toContain(
      `1 PR waits for ${ana.name}'s review`,
    );
    expect(model([wait(answer(501)), wait(answer(502))]).section.summary).toContain(
      `2 PRs wait for ${ana.name}'s review`,
    );
    expect(model([]).section.summary).not.toContain("wait for");
  });

  it("never touches the user's own sections", () => {
    const base = buildTimelineModel({
      ...inputOf("agile"),
      team: teamInput(snapshotOf(worldOf("agile"))),
    });
    const withWaiting = model([wait(answer(501))]).m;
    expect(JSON.stringify(withWaiting.personSections[0])).toBe(
      JSON.stringify(base.personSections[0]),
    );
  });
});

describe("the person's teams (022 FR-011)", () => {
  const team = (name: string, ...areas: [string, boolean][]): Team => ({
    id: name,
    name,
    member: true,
    teamField: "System.AreaPath",
    areas: areas.map(([value, includeChildren]) => ({ value, includeChildren })),
    workingDays: [],
    sprints: [],
    problems: [],
  });
  const item = (id: number, area?: string): [number, WorkItem] => [
    id,
    { id, fields: area === undefined ? {} : { "System.AreaPath": area } },
  ];
  const items = new Map([
    item(1, "P\\Alpha\\Web"),
    item(2, "P\\Beta"),
    item(3, "P\\Gamma"),
    item(4),
  ]);
  const teams = [
    team("T-A", ["P\\Alpha", true]),
    team("T-B", ["P\\Beta", false]),
    team("T-C", ["P\\Zed", true]),
  ];

  it("names the teams whose areas hold the items, in the teams' order, each once", () => {
    expect(teamsOfPerson([2, 1, 1], items, teams)).toEqual(["T-A", "T-B"]);
  });

  it("matches on whole path segments, without case, and children only when included", () => {
    const t = [team("T-B", ["p\\beta", false]), team("T-X", ["P\\Alp", true])];
    expect(teamsOfPerson([2], items, t)).toEqual(["T-B"]);
    expect(teamsOfPerson([1], items, [team("T-A", ["P\\Alpha", false])])).toBeUndefined();
    expect(teamsOfPerson([1], items, t)).toBeUndefined();
  });

  it("is none when no team matches, no team is read, or the area path is unknown", () => {
    expect(teamsOfPerson([3], items, teams)).toBeUndefined();
    expect(teamsOfPerson([4, 99], items, teams)).toBeUndefined();
    expect(teamsOfPerson([1], items, [])).toBeUndefined();
    expect(teamsOfPerson([1], items, undefined)).toBeUndefined();
    expect(teamsOfPerson([], items, teams)).toBeUndefined();
  });

  it.each(SLUGS)(
    "on %s: the person's section carries the teams of their items, or none",
    (slug) => {
      const w = worldOf(slug);
      const team0 = teamOf(slug);
      const snap = snapshotOf(w);
      const sections = buildTimelineModel({
        ...inputOf(slug),
        team: teamInput(snap),
      }).personSections.filter((s) => !s.you);
      for (const s of sections) {
        const pw = snap.people.find((p) => p.person.id === s.id)!;
        expect(s.teams).toEqual(teamsOfPerson(pw.itemIds, snap.items, [team0]));
      }
      const none = buildTimelineModel({
        ...inputOf(slug, { teams: [] }),
        team: teamInput(snap),
      }).personSections.filter((s) => !s.you);
      expect(none.every((s) => s.teams === undefined)).toBe(true);
    },
  );
});
