import { describe, expect, it } from "vitest";
import { inTimeUnit, ratioSteps, unitsOfHours, velocityOf, velocitySteps } from "./conversion";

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

describe("ratioSteps", () => {
  const conv = { kind: "ratio", unitsPerDay: 1, focus: 0.7, hoursPerDay: 8 } as const;

  it("60 h at 8 h/day, 1 unit/day, 70 %: 7.5 days, 5.3 units", () => {
    const s = ratioSteps(60, conv);
    expect(s.days).toBe(7.5);
    expect(s.units).toBeCloseTo(5.25, 10);
    expect(s.unitsRounded).toBe(5.3);
  });

  it("matches unitsOfHours", () => {
    expect(ratioSteps(42, conv).units).toBe(unitsOfHours(conv, 42, { hours: 0 }));
  });
});

describe("velocitySteps", () => {
  it("velocity × hours ÷ team hours, same as unitsOfHours", () => {
    const team = { hours: 120, velocity: 25 };
    const s = velocitySteps(30, team);
    expect(s?.units).toBe(6.25);
    expect(s?.unitsRounded).toBe(6.3);
    expect(s?.units).toBe(unitsOfHours({ kind: "velocity", sprints: 3 }, 30, team));
  });

  it("no velocity or no team hours: undefined", () => {
    expect(velocitySteps(30, { hours: 120 })).toBeUndefined();
    expect(velocitySteps(30, { hours: 0, velocity: 24 })).toBeUndefined();
  });
});

describe("inTimeUnit (048)", () => {
  const conv = { kind: "ratio", unitsPerDay: 1, focus: 0.5, hoursPerDay: 8 } as const;
  it("hours: the stored ratio; days: one per day, stored value untouched", () => {
    expect(inTimeUnit(conv, undefined)).toBe(conv);
    expect(inTimeUnit(conv, "hours")).toBe(conv);
    const days = inTimeUnit(conv, "days");
    expect(days).toEqual({ ...conv, hoursPerDay: 1 });
    expect(conv.hoursPerDay).toBe(8);
    expect(unitsOfHours(days, 5, { hours: 0 })).toBe(2.5);
  });
  it("velocity share: unchanged", () => {
    const v = { kind: "velocity", sprints: 3 } as const;
    expect(inTimeUnit(v, "days")).toBe(v);
  });
});
