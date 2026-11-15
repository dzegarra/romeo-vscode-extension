import { describe, expect, it } from "vitest";
import { workingDaysWaited } from "./waiting";

const WEEK = ["monday", "tuesday", "wednesday", "thursday", "friday"];
const ALL = [...WEEK, "saturday", "sunday"];

describe("workingDaysWaited (009 FR-003, T004)", () => {
  it("0 on the day of publication", () => {
    expect(workingDaysWaited("2026-11-16T09:00:00Z", "2026-11-16", WEEK)).toBe(0);
  });
  it("a Friday PR seen on Monday has waited 1 working day", () => {
    expect(workingDaysWaited("2026-11-13T15:00:00Z", "2026-11-16", WEEK)).toBe(1);
  });
  it("a team that works every day counts every day", () => {
    expect(workingDaysWaited("2026-11-13T15:00:00Z", "2026-11-16", ALL)).toBe(3);
  });
  it("the publication's date is its calendar day", () => {
    expect(workingDaysWaited("2026-11-09", "2026-11-13", WEEK)).toBe(4);
  });
  it("a date after today: 0", () => {
    expect(workingDaysWaited("2026-11-20T00:00:00Z", "2026-11-16", WEEK)).toBe(0);
  });
});
