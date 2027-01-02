import { describe, expect, it } from "vitest";
import type { Availability } from "../people/availability";
import type { LoadItem } from "../people/load";
import type { TeamSprint } from "../release";
import { LoadBook, type LoadData } from "./loadBook";

const S1 = "P\\R\\S1";
const S2 = "P\\R\\S2";
const sprints: TeamSprint[] = [
  { team: "Team", path: S1, name: "S1", start: 10, end: 19 },
  { team: "Team", path: S2, name: "S2", start: 20, end: 29 },
];
const person = (key: string, sprint: string, days: number): Availability => ({
  person: key,
  team: "Team",
  sprint,
  hours: { X: days * 8 },
  daysOff: [],
});
const load = (sprint: string, id: number, amount: number, assignee?: string) => ({
  team: "Team",
  sprint,
  item: { id, amount, category: "Proposed", ...(assignee ? { assignee } : {}) } as LoadItem,
});
const data = (loads: LoadData["loads"], more: Partial<LoadData> = {}): LoadData => ({
  mode: "pbiEstimates",
  conversion: { kind: "ratio", unitsPerDay: 1, focus: 1, hoursPerDay: 8 },
  availability: [person("a", S1, 8), person("b", S1, 8), person("a", S2, 8), person("b", S2, 8)],
  loads,
  velocity: [],
  activities: ["X"],
  itemActivities: Object.fromEntries(loads.map((l) => [String(l.item.id), "X"])),
  ...more,
});
const book = (d: LoadData, today = 12): LoadBook => LoadBook.of(d, sprints, today)!;

describe("LoadBook", () => {
  it("is there only when capacity is counted in estimates and was read", () => {
    expect(LoadBook.of(undefined, sprints, 12)).toBeUndefined();
    expect(LoadBook.of(data([], { mode: "taskHours" }), sprints, 12)).toBeUndefined();
    expect(LoadBook.of(data([], { mode: undefined }), sprints, 12)).toBeUndefined();
  });

  it("has the cells over capacity from the current sprint on", () => {
    const d = data([load(S1, 1, 5, "a"), load(S1, 2, 5, "a"), load(S2, 3, 9, "b")]);
    expect(book(d).overCells()).toEqual([
      { kind: "person", who: "a", team: "Team", sprint: S1, load: 10, capacity: 8, over: true },
      { kind: "person", who: "b", team: "Team", sprint: S2, load: 9, capacity: 8, over: true },
    ]);
    expect(
      book(d, 22)
        .overCells()
        .map((c) => c.sprint),
    ).toEqual([S2]);
  });

  it("counts a move to a later sprint and a change of person", () => {
    const b = book(data([load(S1, 1, 5, "a"), load(S1, 2, 5, "a"), load(S2, 3, 7, "a")]));
    expect(b.evaluate([{ id: 1, person: "b" }])).toEqual({ overBefore: 1, overAfter: 0 });
    const moved = b.evaluate([{ id: 1, sprint: S2 }]);
    expect([moved.overBefore, moved.overAfter, moved.worse?.sprint]).toEqual([1, 1, S2]);
    expect(b.evaluate([{ id: 99, sprint: S2 }])).toEqual({ overBefore: 1, overAfter: 1 });
    expect(b.itemOf(2)?.amount).toBe(5);
  });

  it("puts a pool over by the free room of its people, and a move of theirs changes it", () => {
    const b = book(data([load(S1, 1, 8, "a"), load(S1, 2, 6, "b"), load(S1, 3, 2)]));
    expect(b.cell("pool", "X", "Team", S1)).toMatchObject({ load: 2, capacity: 2, over: false });
    const more = b.evaluate([{ id: 3, sprint: S2 }]);
    expect(more.overAfter).toBe(0);
    const given = b.evaluate([{ id: 1, person: "b" }]);
    expect(given.worse).toMatchObject({ kind: "person", who: "b" });
    const over = book(data([load(S1, 1, 8, "a"), load(S1, 2, 8, "b"), load(S1, 3, 2)]));
    expect(over.overCells().map((c) => c.kind)).toEqual(["pool"]);
    expect(over.evaluate([{ id: 1, sprint: S2 }]).overAfter).toBe(0);
  });

  it("never warns from missing data", () => {
    const loads = [load(S1, 1, 20, "a"), load(S1, 2, 5)];
    const noVelocity = data(loads, { conversion: { kind: "velocity", sprints: 3 } });
    expect(book(noVelocity).overCells()).toEqual([]);
    expect(book(data(loads, { availability: [] })).overCells()).toEqual([]);
    const unestimated = [load(S1, 1, 8, "a")];
    unestimated.push({ team: "Team", sprint: S1, item: { id: 2, category: "Proposed" } });
    expect(book(data(unestimated)).overCells()).toEqual([]);
  });
});
