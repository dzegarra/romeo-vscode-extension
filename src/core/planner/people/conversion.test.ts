import { describe, expect, it } from "vitest";
import { unitsOfHours, velocityOf } from "./conversion";

describe("velocityOf", () => {
  it("averages the last N sprints, fewer if fewer exist", () => {
    expect(velocityOf([10, 20, 30, 40], 3)).toBe(30);
    expect(velocityOf([10, 20], 3)).toBe(15);
    expect(velocityOf([], 3)).toBeUndefined();
  });
});

describe("unitsOfHours", () => {
  it("velocity share: velocity × hours ÷ team hours", () => {
    const conv = { kind: "velocity", sprints: 3 } as const;
    expect(unitsOfHours(conv, 30, { hours: 120, velocity: 24 })).toBe(6);
    expect(unitsOfHours(conv, 30, { hours: 120 })).toBeUndefined();
    expect(unitsOfHours(conv, 0, { hours: 0, velocity: 24 })).toBeUndefined();
  });

  it("fixed ratio: units per day × focus × hours ÷ hours per day", () => {
    const conv = { kind: "ratio", unitsPerDay: 1, focus: 0.5, hoursPerDay: 8 } as const;
    expect(unitsOfHours(conv, 48, { hours: 0 })).toBe(3);
  });
});
