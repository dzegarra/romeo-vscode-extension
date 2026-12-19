import { describe, expect, it } from "vitest";
import { LARGE_ITEMS, LARGE_PEOPLE, LARGE_TEAMS, largeCapacityFixture } from "./largeFixture.ts";

describe("largeCapacityFixture", () => {
  it("gives equal output for the same seed and a different one for another seed", () => {
    expect(largeCapacityFixture(7)).toEqual(largeCapacityFixture(7));
    expect(largeCapacityFixture(1)).not.toEqual(largeCapacityFixture(2));
  });

  it("has the sizes of 056/FR-001", () => {
    const { plan, capacity, shared } = largeCapacityFixture();
    const plan1 = plan.model.plan;
    expect(plan1.items).toHaveLength(LARGE_ITEMS);
    expect(new Set(plan1.items.map((i) => i.id)).size).toBe(LARGE_ITEMS);
    expect(plan1.cadences).toHaveLength(LARGE_TEAMS);
    expect(capacity.people).toHaveLength(LARGE_PEOPLE);
    const members = Object.values(shared.members ?? {});
    expect(members).toHaveLength(LARGE_TEAMS);
    const seats = members.flat();
    expect(new Set(seats).size).toBe(LARGE_PEOPLE);
    expect(seats.length).toBeGreaterThan(LARGE_PEOPLE);
    expect(capacity.availability.length).toBeGreaterThan(0);
    expect(capacity.loads.length).toBeGreaterThan(0);
    expect(
      shared.capacities.some((c) => Object.values(c.people).some((p) => p.daysOff.length)),
    ).toBe(true);
  });
});
