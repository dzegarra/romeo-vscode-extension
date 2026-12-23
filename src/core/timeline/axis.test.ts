import { describe, expect, it } from "vitest";
import { axisPosition, buildAxis, isCurrent, unionWorkingDays } from "./axis";

const WEEK = [1, 2, 3, 4, 5];
const s1 = {
  id: "a",
  name: "Sprint 1",
  start: "2026-11-09",
  finish: "2026-11-20",
};
const s2 = {
  id: "b",
  name: "Sprint 2",
  start: "2026-11-30",
  finish: "2026-12-04",
};
const at = (y: number, m: number, d: number, h = 12): Date => new Date(y, m - 1, d, h);

describe("buildAxis", () => {
  it("one column per working day, weekends skipped, week separators", () => {
    const axis = buildAxis({
      iterations: [s1],
      workingDays: WEEK,
      now: at(2027, 1, 1),
    });
    // Fr 6 and Th 5 before, Mo 23 and Tu 24 after.
    expect(axis?.days.map((d) => d.date)).toHaveLength(14);
    expect(axis?.days[0]?.label).toBe("Th 5");
    expect(axis?.days.filter((d) => d.weekStart).map((d) => d.date)).toEqual([
      "2026-11-09",
      "2026-11-16",
      "2026-11-23",
    ]);
    expect(axis?.weekends).toBe(false);
  });

  it("2 working days before the first start and after the last end, always (058)", () => {
    for (const now of [at(2026, 12, 1), at(2026, 11, 16)]) {
      const axis = buildAxis({ iterations: [s1], workingDays: WEEK, now });
      expect(axis?.days[0]?.date).toBe("2026-11-05");
      expect(axis?.days.at(-1)?.date).toBe("2026-11-24");
      expect(axis?.before).toBe(2);
      expect(axis?.after).toBe(2);
    }
    expect(buildAxis({ iterations: [s1], workingDays: WEEK, now: at(2026, 12, 1) })?.now).toBe(
      undefined,
    );
  });

  it("now sits inside its day; weekend moments move to the next working day", () => {
    const axis = buildAxis({
      iterations: [s1],
      workingDays: WEEK,
      now: at(2026, 11, 11, 12),
    });
    expect(axis?.now).toBeCloseTo(4.5, 1);
    expect(axis?.nowMs).toBe(at(2026, 11, 11, 12).getTime());
    expect(axisPosition(at(2026, 11, 14).getTime(), axis?.days ?? [])).toBe(7);
  });

  it("gap days between iterations are flagged", () => {
    const axis = buildAxis({
      iterations: [s2, s1],
      workingDays: WEEK,
      now: at(2027, 1, 1),
    });
    const gaps = axis?.days.filter((d) => d.gap).map((d) => d.date);
    expect(gaps).toEqual(["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27"]);
  });

  it("overlapping iterations leave no gap day", () => {
    const other = {
      id: "c",
      name: "Other",
      start: "2026-11-16",
      finish: "2026-11-27",
    };
    const axis = buildAxis({
      iterations: [s1, other],
      workingDays: WEEK,
      now: at(2027, 1, 1),
    });
    expect(axis?.days.some((d) => d.gap)).toBe(false);
  });

  it("showWeekends adds shaded day columns; margins still count working days", () => {
    const axis = buildAxis({
      iterations: [s1],
      workingDays: WEEK,
      now: at(2026, 11, 16),
      showWeekends: true,
    });
    // Nov 5 .. Nov 24: 20 days.
    expect(axis?.days).toHaveLength(20);
    expect(axis?.days.find((d) => d.date === "2026-11-14")?.dayOff).toBe(true);
    expect(axis?.days.find((d) => d.date === "2026-11-14")?.weekStart).toBe(false);
    expect(axis?.days.filter((d) => d.after && !d.dayOff)).toHaveLength(2);
    expect(axis?.weekends).toBe(true);
  });

  it("a day off of the whole team is a weekend: no column, a moment on it moves on (015 US4)", () => {
    const base = { iterations: [s1], workingDays: WEEK, now: at(2027, 1, 1) };
    const axis = buildAxis({ ...base, daysOff: ["2026-11-11"] });
    expect(axis?.days.some((d) => d.date === "2026-11-11")).toBe(false);
    // The 2 margin days are working days: the day off does not count.
    expect(axis?.days[0]?.date).toBe("2026-11-05");
    expect(axis?.days).toHaveLength(13);
    expect(axisPosition(at(2026, 11, 11).getTime(), axis?.days ?? [])).toBe(4);
    const shown = buildAxis({
      ...base,
      daysOff: ["2026-11-11"],
      showWeekends: true,
    });
    expect(shown?.days.find((d) => d.date === "2026-11-11")?.dayOff).toBe(true);
    expect(shown?.days.find((d) => d.date === "2026-11-12")?.weekStart).toBe(false);
  });

  it("a day off of the whole team between two iterations stays a gap day only if drawn", () => {
    const axis = buildAxis({
      iterations: [s2, s1],
      workingDays: WEEK,
      now: at(2027, 1, 1),
      daysOff: ["2026-11-24"],
    });
    expect(axis?.days.filter((d) => d.gap).map((d) => d.date)).toEqual([
      "2026-11-23",
      "2026-11-25",
      "2026-11-26",
      "2026-11-27",
    ]);
  });

  it("no dated iteration, no axis", () => {
    expect(buildAxis({ iterations: [], workingDays: WEEK, now: new Date() })).toBeUndefined();
    expect(
      buildAxis({
        iterations: [{ id: "x", name: "x", start: "", finish: "" }],
        workingDays: WEEK,
        now: new Date(),
      }),
    ).toBeUndefined();
  });

  it("an empty working-days list counts every day", () => {
    const axis = buildAxis({
      iterations: [s1],
      workingDays: [],
      now: at(2027, 1, 1),
    });
    // Nov 7 and 8 (the 2 days before), then Nov 9..20 and Nov 21, 22.
    expect(axis?.days).toHaveLength(16);
  });
});

describe("unionWorkingDays, isCurrent", () => {
  it("is the union of the teams' days, as weekday numbers", () => {
    expect(
      unionWorkingDays([
        ["monday", "Tuesday"],
        ["tuesday", "saturday"],
      ]),
    ).toEqual([1, 2, 6]);
  });
  it("is current from the first to the last day, both included", () => {
    expect(isCurrent(s1, at(2026, 11, 20, 23))).toBe(true);
    expect(isCurrent(s1, at(2026, 11, 21, 1))).toBe(false);
  });
});
