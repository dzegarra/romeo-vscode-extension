import { describe, expect, it } from "vitest";
import { localDate, workingDaysLeft } from "./workingDays";

const WEEK = ["monday", "tuesday", "wednesday", "thursday", "friday"];

describe("workingDaysLeft (003/FR-006)", () => {
  it("Saturday 14 Nov in a 9–20 Nov sprint → 5", () => {
    expect(workingDaysLeft("2026-11-14", "2026-11-20", WEEK)).toBe(5);
  });
  it("today counts, the last day counts", () => {
    expect(workingDaysLeft("2026-11-20", "2026-11-20", WEEK)).toBe(1);
    expect(workingDaysLeft("2026-11-16", "2026-11-20", WEEK)).toBe(5);
  });
  it("a team working on Saturdays", () => {
    expect(workingDaysLeft("2026-11-14", "2026-11-20", [...WEEK, "saturday"])).toBe(6);
  });
  it("across a daylight saving change (25 Oct 2026 in Europe, 1 Nov in the US)", () => {
    expect(workingDaysLeft("2026-10-23", "2026-11-03", WEEK)).toBe(8);
  });
  it("team days off are subtracted (P3)", () => {
    expect(
      workingDaysLeft("2026-11-14", "2026-11-20", WEEK, [
        { start: "2026-11-18T00:00:00Z", end: "2026-11-19T00:00:00Z" },
      ]),
    ).toBe(3);
  });
  it("after the end → 0", () => {
    expect(workingDaysLeft("2026-11-21", "2026-11-20", WEEK)).toBe(0);
  });
  it("localDate uses the local calendar", () => {
    expect(localDate(new Date(2026, 10, 14, 23, 59))).toBe("2026-11-14");
  });
});
