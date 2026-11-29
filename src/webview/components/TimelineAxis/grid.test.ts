import { describe, expect, it } from "vitest";
import type { AxisDay } from "../../../core/timeline/types.ts";
import { dayOffRuns, runs } from "./grid.ts";

const d = (over: Partial<AxisDay> = {}): AxisDay => ({
  date: "2026-11-16",
  label: "Mo 16",
  weekStart: false,
  today: false,
  before: false,
  after: false,
  gap: false,
  startMs: 0,
  endMs: 1,
  ...over,
});

describe("runs", () => {
  it("joins neighbouring days that satisfy the test", () => {
    const days = [d({ today: true }), d({ today: true }), d(), d({ today: true })];
    expect(runs(days, (x) => x.today)).toEqual([
      [0, 2],
      [3, 4],
    ]);
  });
});

describe("dayOffRuns", () => {
  it("is empty without days off", () => {
    expect(dayOffRuns([d(), d({ gap: true }), d({ after: true })])).toEqual([]);
  });
  it("goes on across sprint, gap and margin days", () => {
    const days = [
      d(),
      d({ dayOff: true }),
      d({ dayOff: true, gap: true }),
      d({ dayOff: true, after: true }),
      d({ after: true }),
      d({ dayOff: true, before: true }),
    ];
    expect(dayOffRuns(days)).toEqual([
      [1, 4],
      [5, 6],
    ]);
  });
});
