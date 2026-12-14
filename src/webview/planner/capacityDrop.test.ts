import { describe, expect, it } from "vitest";
import { dropOutcome, type DropItem, type DropLane } from "./capacityDrop.ts";

const cells = [
  { col: 0, sprint: "Sprint 6" },
  { col: 1, sprint: "Sprint 7" },
];
const bo: DropLane = { team: "A", kind: "person", person: "bo", activities: ["BE"], cells };
const pool: DropLane = { team: "A", kind: "pool", activities: [], activity: "BE", cells };
const item: DropItem = { team: "A", sprint: "Sprint 6", assignee: "ann", activity: "BE" };
const name = (p: string): string => (p === "bo" ? "Bo" : p);

describe("dropOutcome (035/FR-015)", () => {
  it("gives to a person with the sprint of the cell", () => {
    expect(dropOutcome("pbiEstimates", item, bo, 1, name)).toEqual({
      kind: "assign",
      label: "Give to Bo · Sprint 7",
      person: "bo",
      sprint: "Sprint 7",
    });
  });
  it("unassigns on a pool of its activity, refuses another activity", () => {
    expect(dropOutcome("pbiEstimates", item, pool, 0)).toMatchObject({
      kind: "assign",
      label: "Unassign · Sprint 6",
    });
    expect(dropOutcome("pbiEstimates", item, { ...pool, activity: "FE" }, 0)).toEqual({
      kind: "refused",
      label: "Only FE items.",
    });
  });
  it("refuses another team, a person without the activity, and anything outside PBI estimates", () => {
    expect(dropOutcome("pbiEstimates", item, { ...bo, team: "B" }, 0)).toMatchObject({
      kind: "refused",
      label: "Another team.",
    });
    expect(dropOutcome("pbiEstimates", item, { ...bo, activities: ["FE"] }, 0, name)).toMatchObject(
      {
        kind: "refused",
      },
    );
    expect(dropOutcome("taskHours", item, bo, 0)).toMatchObject({ kind: "refused" });
    expect(dropOutcome(undefined, item, bo, 0)).toMatchObject({ kind: "refused" });
  });
  it("the own lane is a plain move, or nothing in its own sprint", () => {
    const own: DropLane = { ...bo, person: "ann" };
    expect(dropOutcome("pbiEstimates", item, own, 1)).toEqual({
      kind: "move",
      label: "Move to Sprint 7",
      team: "A",
      sprint: "Sprint 7",
    });
    expect(dropOutcome("pbiEstimates", item, own, 0)).toEqual({ kind: "none" });
    expect(dropOutcome("taskHours", item, own, 1)).toMatchObject({ kind: "move" });
  });
});
