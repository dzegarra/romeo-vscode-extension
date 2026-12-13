import { describe, expect, it } from "vitest";
import { capacitySummary } from "./summary";
import type { Conversion } from "./settings";
import { unitsOf } from "./units";

const velocity = (sprints: number): Conversion => ({ kind: "velocity", sprints });
const ratio: Conversion = { kind: "ratio", unitsPerDay: 1, focus: 0.7, hoursPerDay: 8 };

describe("capacitySummary", () => {
  it("PBI estimates, velocity, total", () => {
    expect(
      capacitySummary({
        mode: "pbiEstimates",
        conversion: velocity(3),
        activityCapacity: "total",
      }),
    ).toBe(
      "PBI estimates · velocity share (last 3 sprints) · days off counted · activity hours are a guide",
    );
  });
  it("PBI estimates, velocity, per activity, one sprint", () => {
    expect(
      capacitySummary({
        mode: "pbiEstimates",
        conversion: velocity(1),
        activityCapacity: "perActivity",
      }),
    ).toBe(
      "PBI estimates · velocity share (last 1 sprint) · days off counted · each activity's hours are its limit",
    );
  });
  it("PBI estimates, fixed ratio, both rules", () => {
    expect(
      capacitySummary({ mode: "pbiEstimates", conversion: ratio, activityCapacity: "total" }),
    ).toBe(
      "PBI estimates · fixed ratio (8 h = 1 units at 70 %) · days off counted · activity hours are a guide",
    );
    expect(
      capacitySummary({ mode: "pbiEstimates", conversion: ratio, activityCapacity: "perActivity" }),
    ).toContain("each activity's hours are its limit");
  });
  it("task hours ignores the conversion", () => {
    for (const conversion of [velocity(3), ratio]) {
      expect(capacitySummary({ mode: "taskHours", conversion, activityCapacity: "total" })).toBe(
        "Task hours · days off counted · activity hours are a guide",
      );
    }
    expect(
      capacitySummary({ mode: "taskHours", conversion: ratio, activityCapacity: "perActivity" }),
    ).toBe("Task hours · days off counted · each activity's hours are its limit");
  });

  it("names the units: days, and a short estimate name", () => {
    const units = unitsOf({
      timeUnit: "days",
      estimateUnit: { plural: "story points", short: "pts" },
      conversion: ratio,
      activityRules: [],
    });
    expect(
      capacitySummary({
        mode: "pbiEstimates",
        conversion: { ...ratio, hoursPerDay: 1 },
        activityCapacity: "total",
        units,
      }),
    ).toBe(
      "PBI estimates · fixed ratio (1 d = 1 pts at 70 %) · days off counted · activity days are a guide",
    );
  });
  it("defaults: points for a point field, units for another", () => {
    const text = (field: string) =>
      capacitySummary({
        mode: "pbiEstimates",
        conversion: ratio,
        activityCapacity: "total",
        units: unitsOf(undefined, field),
      });
    expect(text("Microsoft.VSTS.Scheduling.StoryPoints")).toContain("8 h = 1 pts at 70 %");
    expect(text("Microsoft.VSTS.Scheduling.Effort")).toContain("8 h = 1 units at 70 %");
  });
  it("a short name left empty is the plural", () => {
    const units = unitsOf({
      estimateUnit: { plural: "points" },
      conversion: ratio,
      activityRules: [],
    });
    expect(units.estimate.short).toBe("points");
  });
});
