import { describe, expect, it } from "vitest";
import { asleepOf, idleWorkingDays, lastChangeOf, markAsleep } from "./asleep";
import type { AxisDay, Span } from "./types";

const DAY = 86_400_000;
const START = Date.parse("2026-03-02T00:00:00"); // a Monday, local time

/** Mon 2 .. Sun 15 March; the weekends are days off, Wed 11 a gap day. */
function days(): AxisDay[] {
  return Array.from({ length: 14 }, (_, i) => {
    const startMs = START + i * DAY;
    const wd = new Date(startMs).getDay();
    return {
      date: new Date(startMs).toISOString().slice(0, 10),
      label: `d${i}`,
      weekStart: wd === 1,
      ...(wd === 0 || wd === 6 ? { dayOff: true } : {}),
      today: false,
      before: false,
      after: false,
      gap: i === 9,
      startMs,
      endMs: startMs + DAY,
    };
  });
}
const at = (i: number, hour = 12): number => START + i * DAY + hour * 3_600_000;
const iso = (ms: number): string => new Date(ms).toISOString();

describe("idleWorkingDays", () => {
  it("counts the working days after the day of the change up to today", () => {
    expect(idleWorkingDays(at(0), at(1), days())).toBe(1);
    expect(idleWorkingDays(at(0), at(0, 18), days())).toBe(0);
    expect(idleWorkingDays(at(0), at(3), days())).toBe(3);
  });
  it("skips days off and gap days", () => {
    // Fri 6 -> Tue 10: Mon 9 and Tue 10.
    expect(idleWorkingDays(at(4), at(8), days())).toBe(2);
    // Tue 10 -> Thu 12: Wed 11 is a gap, so only Thu 12.
    expect(idleWorkingDays(at(8), at(10), days())).toBe(1);
  });
});

describe("lastChangeOf", () => {
  it("takes the latest valid date", () => {
    expect(lastChangeOf([iso(at(1)), undefined, "nope", iso(at(3))])).toBe(
      at(3),
    );
    expect(lastChangeOf([])).toBeUndefined();
  });
});

describe("asleepOf", () => {
  const base = { inProgress: true, now: new Date(at(3)), days: days() };
  it("is off at 0", () => {
    expect(
      asleepOf({ ...base, afterDays: 0, changedDates: [iso(at(0))] }),
    ).toBeUndefined();
  });
  it("is asleep once the item and its tasks idled long enough", () => {
    const r = asleepOf({
      ...base,
      afterDays: 3,
      changedDates: [iso(at(0)), iso(at(0))],
    });
    expect(r?.days).toBe(3);
    expect(r?.since).toBeCloseTo(0.5);
  });
  it("a task's change keeps the item awake", () => {
    expect(
      asleepOf({
        ...base,
        afterDays: 3,
        changedDates: [iso(at(0)), iso(at(2))],
      }),
    ).toBeUndefined();
  });
  it("only InProgress items sleep, and an unknown date does not", () => {
    expect(
      asleepOf({
        ...base,
        afterDays: 1,
        inProgress: false,
        changedDates: [iso(at(0))],
      }),
    ).toBeUndefined();
    expect(
      asleepOf({ ...base, afterDays: 1, changedDates: [undefined] }),
    ).toBeUndefined();
  });
  it("does not count a weekend", () => {
    const r = asleepOf({
      inProgress: true,
      afterDays: 2,
      changedDates: [iso(at(4))],
      now: new Date(at(7)),
      days: days(),
    });
    expect(r).toBeUndefined(); // Fri -> Mon is 1 working day
  });
});

describe("markAsleep", () => {
  const span = (
    from: number,
    to: number,
    kind: Span["kind"] = "state",
  ): Span => ({ from, to, kind, label: "x" });
  it("marks the state spans that reach past the last change", () => {
    const out = markAsleep([span(0, 2), span(2, 5), span(2, 5, "phase")], 3);
    expect(out.map((s) => s.asleep === true)).toEqual([false, true, false]);
  });
});
