import { describe, expect, it } from "vitest";
import { refreshIntervals } from "./intervals";

describe("refreshIntervals (006 T012, FR-006)", () => {
  it("defaults: 120 s and 10 min", () => {
    expect(refreshIntervals(undefined, undefined)).toEqual({ fastMs: 120_000, slowMs: 600_000 });
  });
  it("the fast interval is never under 30 s", () => {
    expect(refreshIntervals(5, 10).fastMs).toBe(30_000);
    expect(refreshIntervals(45, 10).fastMs).toBe(45_000);
  });
  it("the slow interval is never shorter than the fast one", () => {
    expect(refreshIntervals(600, 2)).toEqual({ fastMs: 600_000, slowMs: 600_000 });
  });
  it("a value that is not a number gives the default", () => {
    expect(refreshIntervals("90", Number.NaN)).toEqual({ fastMs: 120_000, slowMs: 600_000 });
  });
});
