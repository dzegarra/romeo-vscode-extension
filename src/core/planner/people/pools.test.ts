import { describe, expect, it } from "vitest";
import type { Availability } from "./availability";
import { meterOf, type LoadItem } from "./load";
import { poolFreeRoom, unitsInSprint } from "./pools";

const person = (key: string, hours: Record<string, number>): Availability => ({
  person: key,
  team: "Team",
  sprint: "P\\S1",
  hours,
  daysOff: [],
});
const ratio = { kind: "ratio", unitsPerDay: 1, focus: 1, hoursPerDay: 8 } as const;
const item = (id: number, assignee: string, amount: number): LoadItem => ({
  id,
  assignee,
  amount,
  category: "Proposed",
});
const people = [person("a", { X: 40, Y: 40 }), person("b", { X: 16 }), person("c", { Y: 8 })];

describe("unitsInSprint", () => {
  it("converts, and gives nothing without what it needs", () => {
    expect(unitsInSprint(ratio, 20, people, undefined)).toBe(2.5);
    expect(unitsInSprint(undefined, 20, people, undefined)).toBeUndefined();
    expect(unitsInSprint({ kind: "velocity", sprints: 3 }, 20, people, undefined)).toBeUndefined();
  });
});

describe("poolFreeRoom", () => {
  const base = {
    availability: [...people, person("a", { X: 40 })],
    activity: "X",
    conversion: ratio,
  };

  it("total: the whole capacity of each person with the activity, once, less all their load", () => {
    const room = poolFreeRoom({
      ...base,
      perActivity: false,
      meterOfPerson: (p) => meterOf([item(1, p, 3)], p === "a" ? 10 : 2, ""),
      items: () => [],
    });
    expect(room).toBe(7);
  });

  it("perActivity: the hours in the activity less their items of it", () => {
    const room = poolFreeRoom({
      ...base,
      perActivity: true,
      meterOfPerson: () => meterOf([], undefined, ""),
      items: () => [item(1, "a", 2), item(2, "b", 5)],
    });
    expect(room).toBe(3);
  });
});
