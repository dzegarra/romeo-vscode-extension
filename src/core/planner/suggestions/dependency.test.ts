import { describe, expect, it } from "vitest";
import type { Availability } from "../people/availability";
import type { PlannerItem } from "../items";
import { teamSprintsInOrder } from "../cadences";
import { buildPlannerModel } from "../model";
import { plannerFixture } from "../plannerFixture";
import type { TeamSprint } from "../release";
import { findSuggestions, type FindInput } from "./find";
import { LoadBook } from "./loadBook";

// Sprint n of the team runs on days [n * 10, n * 10 + 10).
const sprint = (n: number, team = "Team", more: Partial<TeamSprint> = {}): TeamSprint => ({
  team,
  path: `P\\R\\S${String(n)}`,
  name: `S${String(n)}`,
  start: n * 10,
  end: n * 10 + 9,
  ...more,
});
const sprints = [1, 2, 3, 4].map((n) => sprint(n));
const item = (id: number, n: number, more: Partial<PlannerItem> = {}): PlannerItem => ({
  id,
  rev: 1,
  type: "t",
  title: `Item ${String(id)}`,
  state: "Open",
  level: "requirement",
  tone: "new",
  open: true,
  effort: 3,
  team: "Team",
  assignee: { key: "a", name: "Ann" },
  iterationPath: `P\\R\\S${String(n)}`,
  from: n * 10,
  to: n * 10 + 10,
  outside: false,
  predecessorIds: [],
  successorIds: [],
  ...more,
});
/** #1 in S3, its successor #2 in S2. */
const pair = (p: Partial<PlannerItem> = {}, s: Partial<PlannerItem> = {}): PlannerItem[] => [
  item(1, 3, { successorIds: [2], ...p }),
  item(2, 2, s),
];
const find = (items: PlannerItem[], more: Partial<FindInput> = {}) =>
  findSuggestions({ items, sprints, today: 12, ...more });
const moves = (items: PlannerItem[], more: Partial<FindInput> = {}) =>
  find(items, more)[0]?.options.map((o) => o.edit);

const person = (key: string, n: number, days: number): Availability => ({
  person: key,
  team: "Team",
  sprint: `P\\R\\S${String(n)}`,
  hours: { X: days * 8 },
  daysOff: [],
});
const book = (loads: [sprint: number, id: number, amount: number, who?: string][]) =>
  LoadBook.of(
    {
      mode: "pbiEstimates",
      conversion: { kind: "ratio", unitsPerDay: 1, focus: 1, hoursPerDay: 8 },
      availability: [1, 2, 3, 4].map((n) => person("a", n, 8)),
      loads: loads.map(([n, id, amount, who]) => ({
        team: "Team",
        sprint: `P\\R\\S${String(n)}`,
        item: { id, amount, category: "Proposed", ...(who ? { assignee: who } : {}) },
      })),
      velocity: [],
      activities: ["X"],
    },
    sprints,
    12,
  )!;

describe("Dependency cards (FR-004)", () => {
  it("moves the predecessor as late, then the successor as early, as ends the lateness", () => {
    const [card] = find(pair());
    expect(card).toMatchObject({ key: "dependency:1>2", n: 1, targetIds: [2, 1], from: 20 });
    expect(card?.title).toBe("#2 Item 2 waits for #1, planned later");
    expect(card?.why).toBe("#2 is in S2; its predecessor #1 Item 1 is in S3.");
    expect(card?.options).toEqual([
      {
        text: "Move #1 to S2: estimate 3",
        edit: { type: "move", id: 1, sprint: "P\\R\\S2" },
        impact: ["Late pairs 1 → 0"],
      },
      {
        text: "Move #2 to S3: estimate 3",
        edit: { type: "move", id: 2, sprint: "P\\R\\S3" },
        impact: ["Late pairs 1 → 0"],
      },
    ]);
  });

  it("offers each item the sprints of its own team, by their days", () => {
    const other = [sprint(1, "Other", { path: "P\\R\\O1", name: "O1", start: 5, end: 24 })];
    const items = [
      item(1, 3, { successorIds: [2] }),
      item(2, 1, { team: "Other", iterationPath: "P\\R\\O1", from: 5, to: 25 }),
    ];
    // O1 overlaps S2 and S1: the predecessor may go to S2, its latest sprint that is not after O1.
    expect(moves(items, { sprints: [...sprints, ...other] })).toEqual([
      { type: "move", id: 1, sprint: "P\\R\\S2" },
    ]);
  });

  it("keeps the other option when one item is started, done or outside", () => {
    const only2 = [{ type: "move", id: 2, sprint: "P\\R\\S3" }];
    expect(moves(pair({ tone: "committed" }))).toEqual(only2);
    expect(moves(pair({ outside: true }))).toEqual(only2);
    expect(find(pair({ open: false, tone: "done" }))).toEqual([]);
    expect(find(pair({}, { outside: true }))).toEqual([]);
  });

  it("keeps a card with no option and says why", () => {
    const [card] = find(pair({ tone: "committed" }, { tone: "committed" }));
    expect(card?.options).toEqual([]);
    expect(card?.why).toContain("No safe change: #1 cannot move: #1 is Open");
    expect(card?.why).toContain("#2 cannot move");
  });

  it("never makes another pair late", () => {
    const items = [...pair({}, { successorIds: [3] }), item(3, 2, { predecessorIds: [2] })];
    const card = find(items).find((c) => c.key === "dependency:1>2");
    expect(card?.options.map((o) => o.edit)).toEqual([{ type: "move", id: 1, sprint: "P\\R\\S2" }]);
    expect(card?.why).not.toContain("No safe change");
  });

  it("never moves before the current sprint or into a projected one", () => {
    const some = [sprint(2), sprint(3), sprint(4, "Team", { projected: true })];
    const [card] = find(pair(), { today: 35, sprints: some });
    expect(card?.options.map((o) => o.edit)).toEqual([{ type: "move", id: 2, sprint: "P\\R\\S3" }]);
    const none = find(pair(), { today: 45, sprints: some })[0];
    expect(none?.options).toEqual([]);
    expect(none?.why).toContain("#1 cannot move: no sprint of Team ends the lateness");
  });

  it("refuses over capacity only with a load book, and says the free room", () => {
    const load = book([
      [2, 3, 6, "a"],
      [2, 2, 3, "a"],
      [3, 1, 3, "a"],
      [3, 4, 1, "a"],
    ]);
    const [card] = find(pair(), { load, unit: "pts" });
    expect(card?.options.map((o) => o.text)).toEqual([
      // S2, the latest, would put Ann over: S1 is the latest one with room.
      "Move #1 to S1: estimate 3 pts, Ann has 8 pts free there",
      "Move #2 to S3: estimate 3 pts, Ann has 4 pts free there",
    ]);
    expect(find(pair())[0]?.options).toHaveLength(2);
    const full = book([
      [2, 3, 6, "a"],
      [2, 2, 3, "a"],
      [3, 1, 3, "a"],
      [3, 4, 5, "a"],
      [4, 5, 8, "a"],
      [1, 6, 8, "a"],
    ]);
    expect(find(pair(), { load: full })[0]?.why).toContain(
      "#1 cannot move: Ann would be over capacity in S2",
    );
  });

  it("says the new dates of the parent only when a date field is named", () => {
    const parent = item(9, 2, { level: "card", type: "Card" });
    const items = [parent, ...pair({ parentId: 9 }, { parentId: 9 })];
    const dates = {
      setting: { start: "F.Start", target: "F.Target" },
      typeFields: new Map([
        [
          "Card",
          new Map([
            ["F.Start", "dateTime"],
            ["F.Target", "dateTime"],
          ]),
        ],
      ]),
      range: { start: 0, end: 100 },
    };
    const texts = (more: Partial<FindInput>) => find(items, more)[0]?.options.map((o) => o.text);
    expect(texts({ dates })?.[0]).toContain("#9 ends Jan 30 instead of Feb 9");
    expect(texts({ dates })?.[1]).toContain("#9 starts Jan 31 instead of Jan 21");
    expect(texts({ dates: { ...dates, setting: {} } })?.join()).not.toContain("#9");
    expect(texts({})?.join()).not.toContain("#9");
  });
});

describe.each(["basic", "agile", "scrum", "cmmi"] as const)("the %s fixtures", (slug) => {
  it("give a card for a predecessor planned after its successor, with both moves", () => {
    const input = plannerFixture(slug, { kind: "range", start: 0, end: 100_000 });
    const model = buildPlannerModel(input);
    // As the model places them: each team's overlaps trimmed.
    const teams = input.teams.map((t) => ({ ...t, sprints: teamSprintsInOrder(t.sprints) }));
    const all = teams.flatMap((t) => t.sprints);
    const team = teams.find((t) => t.sprints.length >= 2)!;
    const [first, second] = team.sprints as [TeamSprint, TeamSprint];
    const requirements = model.items.filter((i) => i.level === "requirement");
    const a = requirements[0]!;
    const b = requirements[1]!;
    const at = (i: PlannerItem, s: TeamSprint): PlannerItem => ({
      ...i,
      team: team.name,
      tone: "new",
      open: true,
      outside: false,
      iterationPath: s.path,
      from: s.start,
      to: s.end + 1,
      predecessorIds: [],
      successorIds: [],
    });
    const items = [{ ...at(a, second), successorIds: [b.id] }, at(b, first)];
    const [card] = findSuggestions({ items, sprints: all, today: first.start });
    expect(card?.key).toBe(`dependency:${String(a.id)}>${String(b.id)}`);
    expect(card?.options.map((o) => o.edit)).toEqual([
      { type: "move", id: a.id, sprint: first.path },
      { type: "move", id: b.id, sprint: second.path },
    ]);
  });
});
