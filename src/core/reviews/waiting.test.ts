import { describe, expect, it } from "vitest";
import { addWorkingMs, workingDaysWaited, workingMsBetween } from "./waiting";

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

describe("working time in ms (020 FR-006)", () => {
  const at = (day: number, h = 0, m = 0) => new Date(2026, 10, day, h, m).getTime(); // Nov 2026: 13 is Friday
  const H = 3_600_000;
  it("the weekend does not count", () => {
    expect(workingMsBetween(at(13, 16), at(16, 16), WEEK)).toBe(8 * H + 16 * H);
  });
  it("a team that works every day counts every day", () => {
    expect(workingMsBetween(at(13, 16), at(16, 16), ALL)).toBe(72 * H);
  });
  it("no working days known: Monday to Friday", () => {
    expect(workingMsBetween(at(13, 16), at(16, 16), [])).toBe(24 * H);
    expect(workingMsBetween(at(13, 16), at(16, 16), ["noday"])).toBe(24 * H);
  });
  it("0 when the end is not after the start", () => {
    expect(workingMsBetween(at(16), at(13), WEEK)).toBe(0);
  });
  it("addWorkingMs skips the weekend and starts a non-working start on the next working day", () => {
    expect(addWorkingMs(at(13, 16), 48 * H, WEEK)).toBe(at(17, 16));
    expect(addWorkingMs(at(14, 10), 2 * H, WEEK)).toBe(at(16, 2));
    expect(addWorkingMs(at(13, 16), 48 * H, ALL)).toBe(at(15, 16));
  });
  it("is the inverse of workingMsBetween", () => {
    const due = addWorkingMs(at(12, 9, 30), 72 * H, WEEK);
    expect(workingMsBetween(at(12, 9, 30), due, WEEK)).toBe(72 * H);
  });
});
