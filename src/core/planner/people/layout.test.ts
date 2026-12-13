import { describe, expect, it } from "vitest";
import { parseDay } from "../dates";
import {
  layoutByPerson,
  layoutByTeam,
  personPieces,
  sortCellCards,
  type PeopleCard,
  type PeopleInput,
  type PeoplePerson,
} from "./layout";
import type { Meter } from "./load";

const card = (over: Partial<PeopleCard> & { id: number }): PeopleCard => ({
  kind: "requirement",
  category: "Proposed",
  team: "A",
  sprint: "s1",
  ...over,
});
const person = (key: string, over: Partial<PeoplePerson> = {}): PeoplePerson => ({
  key,
  name: key,
  teams: ["A"],
  activities: {},
  ...over,
});
const base = (over: Partial<PeopleInput> = {}): PeopleInput => ({
  teams: ["A", "B"],
  sprints: { A: ["s1", "s2"], B: ["t1"] },
  activities: ["Dev", "Test"],
  mode: "pbiEstimates",
  people: [],
  cards: [],
  ...over,
});

describe("sortCellCards", () => {
  it("orders by category, then requirements before Bugs, ties in model order", () => {
    const cards = [
      card({ id: 1, category: "Completed" }),
      card({ id: 2, category: "Proposed", kind: "bug" }),
      card({ id: 3, category: "Resolved" }),
      card({ id: 4, category: "Proposed" }),
      card({ id: 5, category: "InProgress", kind: "bug" }),
      card({ id: 6, category: "Proposed" }),
      card({ id: 7, category: "Unknown" }),
    ];
    expect(sortCellCards(cards).map((c) => c.id)).toEqual([5, 4, 6, 2, 3, 1, 7]);
  });
});

describe("layoutByTeam", () => {
  const hide = (...keys: string[]): ReadonlySet<string> => new Set(keys);
  const people = [
    person("zoe", { activities: { A: ["Test"] } }),
    person("yan", { activities: { A: ["Test", "Dev"] } }),
    person("ann", { activities: { A: ["Dev"] } }),
    person("bob", { teams: ["A", "B"], activities: { A: ["Dev"], B: ["Test"] } }),
    person("eve", { activities: {} }),
  ];

  it("groups by activity order then No activity, people by name, a person in each of their activities", () => {
    const cards = [
      card({ id: 1, assignee: "zoe" }),
      card({ id: 2, assignee: "ann" }),
      card({ id: 3, assignee: "bob" }),
      card({ id: 4, assignee: "eve" }),
      card({ id: 5, assignee: "yan" }),
      card({ id: 6, assignee: "bob", team: "B", sprint: "t1" }),
    ];
    const out = layoutByTeam(base({ people, cards }));
    const a = out.sections[0]!;
    expect(a.team).toBe("A");
    expect(a.groups.map((g) => [g.activity, g.lanes.map((l) => l.person)])).toEqual([
      ["Dev", ["ann", "bob", "yan"]],
      ["Test", ["yan", "zoe"]],
      [undefined, ["eve"]],
    ]);
    // yan has both activities, listed in activity order, and stands in each, a lane key per activity
    expect(a.groups[0]!.lanes[2]!.activities).toEqual(["Dev", "Test"]);
    expect(a.groups[0]!.lanes[2]!.key).not.toBe(a.groups[1]!.lanes[0]!.key);
    // bob stands in team B with his activity there
    expect(out.sections[1]!.groups[0]!.activity).toBe("Test");
  });

  it("a person in two activities: each lane has the cards of its activity, the others go to the first", () => {
    const yan = person("yan", { activities: { A: ["Dev", "Test"] } });
    const cards = [
      card({ id: 1, assignee: "yan", activity: "Dev" }),
      card({ id: 2, assignee: "yan", activity: "Test" }),
      card({ id: 3, assignee: "yan" }),
      card({ id: 4, assignee: "yan", activity: "Design" }),
    ];
    const out = layoutByTeam(base({ people: [yan], cards, mode: "pbiEstimates" }));
    const ids = (g: number): number[] =>
      out.sections[0]!.groups[g]!.lanes[0]!.cells.flatMap((c) => c.cardIds);
    expect(ids(0)).toEqual([1, 3, 4]);
    expect(ids(1)).toEqual([2]);
  });

  it("draws every known person; hidden ones go unless they have a card", () => {
    const ps = [person("ann"), person("bob"), person("cy")];
    const cards = [card({ id: 1, assignee: "ann" })];
    const lanes = (hidden?: string[]) =>
      layoutByTeam(
        base({ people: ps, cards, ...(hidden ? { hidden: new Set(hidden) } : {}) }),
      ).sections[0]!.groups[0]!.lanes.map((l) => l.person);
    expect(lanes()).toEqual(["ann", "bob", "cy"]);
    expect(lanes(["bob", "ann"])).toEqual(["ann", "cy"]);
    const byPerson = layoutByPerson(
      base({ people: ps, cards, hidden: new Set(["ann", "bob"]) }),
    ).sections.map((x) => x.person);
    expect(byPerson).toEqual(["ann", "cy"]);
  });

  it("puts cells in the team's sprints, ordered", () => {
    const cards = [
      card({ id: 1, assignee: "ann", category: "Completed" }),
      card({ id: 2, assignee: "ann", category: "InProgress" }),
      card({ id: 3, assignee: "ann", sprint: "s2" }),
      card({ id: 4, assignee: "ann", sprint: "other" }),
    ];
    const lane = layoutByTeam(base({ people, cards })).sections[0]!.groups[0]!.lanes[0]!;
    expect(lane.cells).toEqual([
      { sprint: "s1", cardIds: [2, 1] },
      { sprint: "s2", cardIds: [3] },
    ]);
  });

  it("adds a pool per activity with unassigned cards, and No activity only when needed", () => {
    const cards = [
      card({ id: 1, assignee: "ann" }),
      card({ id: 2, activity: "Dev" }),
      card({ id: 3, activity: "Test", kind: "bug" }),
    ];
    const idle = hide("zoe", "yan", "bob", "eve");
    const none = layoutByTeam(base({ people, cards, hidden: idle })).sections[0]!;
    expect(none.groups.map((g) => g.lanes.map((l) => `${l.kind}:${l.activity ?? ""}`))).toEqual([
      ["person:", "pool:Dev"],
      ["pool:Test"],
    ]);
    const out = layoutByTeam(base({ people, cards: [...cards, card({ id: 4 })], hidden: idle }));
    const g = out.sections[0]!.groups.at(-1)!;
    expect(g.activity).toBeUndefined();
    expect(g.lanes[0]).toMatchObject({ kind: "pool", cells: [{ cardIds: [4] }, { cardIds: [] }] });
    expect(out.unassignedCount).toBe(3);
    expect(out.noActivityCount).toBe(1);
  });

  it("treats an activity that is not allowed as no activity", () => {
    const out = layoutByTeam(
      base({
        people,
        cards: [card({ id: 1, activity: "Gone" })],
        hidden: hide("zoe", "yan", "ann", "bob", "eve"),
      }),
    );
    expect(out.noActivityCount).toBe(1);
    expect(out.sections[0]!.groups[0]!.lanes[0]).toMatchObject({ kind: "pool" });
  });

  it("has no pool lanes in Task hours", () => {
    const out = layoutByTeam(
      base({
        mode: "taskHours",
        people,
        hidden: hide("zoe", "yan", "bob", "eve"),
        cards: [card({ id: 1, assignee: "ann" }), card({ id: 2, activity: "Dev" })],
      }),
    );
    expect(out.sections[0]!.groups.flatMap((g) => g.lanes.map((l) => l.kind))).toEqual(["person"]);
    expect(out.noActivityCount).toBe(0);
  });

  it("with capacity Off is one plain group of lanes and cards", () => {
    const out = layoutByTeam(
      base({
        mode: undefined,
        people,
        hidden: hide("yan", "bob", "eve"),
        cards: [
          card({ id: 1, assignee: "zoe" }),
          card({ id: 2, assignee: "ann" }),
          card({ id: 3, activity: "Dev" }),
        ],
      }),
    );
    const a = out.sections[0]!;
    expect(a.groups).toHaveLength(1);
    expect(a.groups[0]!.activity).toBeUndefined();
    expect(a.groups[0]!.lanes.map((l) => l.person)).toEqual(["ann", "zoe"]);
    expect(out.noActivityCount).toBe(0);
  });

  it("draws a lane for an assignee nobody listed", () => {
    const out = layoutByTeam(base({ cards: [card({ id: 1, assignee: "x" })] }));
    expect(out.sections[0]!.groups[0]!.lanes[0]).toMatchObject({ person: "x", name: "x" });
  });
});

describe("layoutByPerson", () => {
  const people = [person("zoe", { teams: ["A", "B"], activities: { A: ["Dev"] } }), person("ann")];

  it("has a section per person by name with a lane per team, cells in that team's sprints", () => {
    const out = layoutByPerson(
      base({
        people,
        cards: [
          card({ id: 1, assignee: "zoe" }),
          card({ id: 2, assignee: "zoe", team: "B", sprint: "t1" }),
          card({ id: 3, assignee: "ann" }),
        ],
      }),
    );
    expect(out.sections.map((s) => s.name)).toEqual(["ann", "zoe"]);
    const zoe = out.sections[1]!;
    expect(zoe.lanes.map((l) => [l.team, l.activities, l.cells.map((c) => c.cardIds)])).toEqual([
      ["A", ["Dev"], [[1], []]],
      ["B", [], [[2]]],
    ]);
    expect(out.unassigned).toBeUndefined();
    expect(out.noActivityCount).toBe(0);
  });

  it("adds Unassigned only with unassigned cards, a lane per team, folded above 20", () => {
    const some = layoutByPerson(
      base({ people, cards: [card({ id: 1 }), card({ id: 2, team: "B", sprint: "t1" })] }),
    );
    expect(some.unassigned).toMatchObject({ count: 2, folded: false });
    expect(some.unassigned!.lanes.map((l) => l.team)).toEqual(["A", "B"]);
    expect(some.unassignedCount).toBe(2);
    const many = layoutByPerson(
      base({ people, cards: Array.from({ length: 21 }, (_, i) => card({ id: i + 1 })) }),
    );
    expect(many.unassigned!.folded).toBe(true);
    const twenty = layoutByPerson(
      base({ people, cards: Array.from({ length: 20 }, (_, i) => card({ id: i + 1 })) }),
    );
    expect(twenty.unassigned!.folded).toBe(false);
  });
});

describe("personPieces", () => {
  const d = (iso: string) => parseDay(iso)!;
  const meter = (over: Partial<Meter> = {}): Meter => ({
    done: 0,
    inProgress: 0,
    notStarted: 0,
    over: false,
    notEstimated: 0,
    unit: "",
    ...over,
  });
  const part = (start: string, finish: string, m: Meter) => ({
    sprint: { path: `${start}`, start: d(start), finish: d(finish) },
    meter: m,
    teamDaysOff: [],
    daysOff: [],
  });

  it("returns a lone sprint whole", () => {
    const m = meter({ inProgress: 3.3, notStarted: 2, capacity: 10 });
    const out = personPieces([part("2026-03-02", "2026-03-13", m)]);
    expect(out).toMatchObject([{ start: d("2026-03-02"), end: d("2026-03-13"), meter: m }]);
    expect(out[0]!.parts).toEqual([
      {
        sprint: "2026-03-02",
        team: "",
        days: 10,
        sprintDays: 10,
        share: 1,
        capacity: 10,
        done: 0,
        inProgress: 3.3,
        notStarted: 2,
      },
    ]);
  });

  it("cuts at the other team's boundary and shares by working days", () => {
    // A: Mon 2 to Fri 13 (10 working days); B: Mon 9 to Fri 20.
    const a = part("2026-03-02", "2026-03-13", meter({ done: 4, notStarted: 6, capacity: 10 }));
    const b = part(
      "2026-03-09",
      "2026-03-20",
      meter({ inProgress: 2, capacity: 5, notEstimated: 1 }),
    );
    const out = personPieces([b, a]);
    expect(out.map((p) => [p.start, p.end])).toEqual([
      [d("2026-03-02"), d("2026-03-08")],
      [d("2026-03-09"), d("2026-03-13")],
      [d("2026-03-14"), d("2026-03-20")],
    ]);
    expect(out[0]!.meter).toMatchObject({ done: 2, notStarted: 3, capacity: 5, over: false });
    // overlap: half of A plus half of B
    expect(out[1]!.meter).toMatchObject({ done: 2, notStarted: 3, inProgress: 1, capacity: 7.5 });
    expect(out[2]!.meter).toMatchObject({ inProgress: 1, capacity: 2.5, over: false });
    // B's not-estimated item sits in its first biggest piece
    expect(out.map((p) => p.meter.notEstimated)).toEqual([0, 1, 0]);
  });

  it("returns parts per sprint that add up to the piece", () => {
    const a = {
      ...part("2026-03-02", "2026-03-13", meter({ done: 4, notStarted: 7, capacity: 10 })),
      team: "A",
    };
    const b = {
      ...part("2026-03-09", "2026-03-20", meter({ inProgress: 2, capacity: 5 })),
      team: "B",
    };
    const out = personPieces([a, b]);
    expect(out[1]!.parts.map((p) => [p.team, p.days, p.share])).toEqual([
      ["A", 5, 0.5],
      ["B", 5, 0.5],
    ]);
    expect(out[1]!.parts.map((p) => p.sprintDays)).toEqual([10, 10]);
    for (const piece of out) {
      const sum = (k: "done" | "inProgress" | "notStarted" | "capacity") =>
        Math.round(piece.parts.reduce((n, p) => n + (p[k] ?? 0), 0) * 10) / 10;
      expect(sum("done")).toBe(piece.meter.done);
      expect(sum("inProgress")).toBe(piece.meter.inProgress);
      expect(sum("notStarted")).toBe(piece.meter.notStarted);
      expect(sum("capacity")).toBe(piece.meter.capacity);
    }
  });

  it("marks over only on open work against the prorated capacity, and rounds to one decimal", () => {
    const a = part("2026-03-02", "2026-03-13", meter({ notStarted: 7, capacity: 3 }));
    const b = part("2026-03-09", "2026-03-13", meter({ capacity: 1 }));
    const out = personPieces([a, b]);
    expect(out[0]!.meter).toMatchObject({ notStarted: 3.5, capacity: 1.5, over: true });
  });
});
