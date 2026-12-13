import { describe, expect, it } from "vitest";
import type { ProjectCapacity } from "./settings";
import { defaultEstimateUnit, unitsOf } from "./units";

const base: ProjectCapacity = { conversion: { kind: "velocity", sprints: 3 }, activityRules: [] };

describe("defaultEstimateUnit", () => {
  it("points when the last segment says point, in any case", () => {
    const pts = { plural: "points", short: "pts" };
    expect(defaultEstimateUnit("Microsoft.VSTS.Scheduling.StoryPoints")).toEqual(pts);
    expect(defaultEstimateUnit("Custom.POINT")).toEqual(pts);
  });

  it("units otherwise, also when only an earlier segment says point", () => {
    const units = { plural: "units", short: "units" };
    expect(defaultEstimateUnit("Microsoft.VSTS.Scheduling.Effort")).toEqual(units);
    expect(defaultEstimateUnit("Points.Size")).toEqual(units);
    expect(defaultEstimateUnit(undefined)).toEqual(units);
  });
});

describe("unitsOf", () => {
  it("no settings: hours, 8 h, estimate from the field", () => {
    expect(unitsOf(undefined, "X.StoryPoints")).toEqual({
      time: { short: "h", long: "hours", step: 0.5 },
      estimate: { short: "pts", plural: "points" },
      dailyTarget: 8,
    });
  });

  it("days: 1 d and steps of 0.1", () => {
    const u = unitsOf({ ...base, timeUnit: "days" });
    expect(u.time).toEqual({ short: "d", long: "days", step: 0.1 });
    expect(u.dailyTarget).toBe(1);
    expect(u.estimate).toEqual({ short: "units", plural: "units" });
  });

  it("a typed target and estimate unit win; no short falls back to the plural", () => {
    const u = unitsOf({
      ...base,
      timeUnit: "days",
      dailyTarget: 0.8,
      estimateUnit: { plural: "tickets" },
    });
    expect(u.dailyTarget).toBe(0.8);
    expect(u.estimate).toEqual({ short: "tickets", plural: "tickets" });
  });
});
