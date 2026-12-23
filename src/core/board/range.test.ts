import { describe, expect, it } from "vitest";
import { isWeekday, parseDay, type Day } from "../planner/dates";
import { EDGE_WORKING_DAYS, timelineRange } from "./range";

const d = (iso: string): Day => parseDay(iso) as Day;

describe("timelineRange", () => {
  it("is undefined without sprints", () => {
    expect(timelineRange([], isWeekday)).toBeUndefined();
  });
  it("adds 2 working days on each side, over weekends", () => {
    expect(EDGE_WORKING_DAYS).toBe(2);
    // Mon 2026-01-05 .. Fri 2026-01-16: two working days before is Thu 01-01, after is Tue 01-20
    const r = timelineRange([{ start: d("2026-01-05"), end: d("2026-01-16") }], isWeekday);
    expect(r).toEqual({ from: d("2026-01-01"), to: d("2026-01-20") });
  });
  it("uses the earliest start and the latest end", () => {
    const r = timelineRange(
      [
        { start: d("2026-01-12"), end: d("2026-01-14") },
        { start: d("2026-01-07"), end: d("2026-01-09") },
      ],
      isWeekday,
    );
    expect(r).toEqual({ from: d("2026-01-05"), to: d("2026-01-16") });
  });
  it("skips team days off", () => {
    const off = d("2026-01-02");
    const r = timelineRange(
      [{ start: d("2026-01-05"), end: d("2026-01-05") }],
      (x) => isWeekday(x) && x !== off,
    );
    expect(r?.from).toBe(d("2025-12-31"));
  });
  it("stops when there is no working day at all", () => {
    expect(timelineRange([{ start: 10, end: 10 }], () => false)).toBeDefined();
  });
});
