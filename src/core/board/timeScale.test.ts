import { describe, expect, it } from "vitest";
import { parseDay, type Day } from "../planner/dates";
import {
  BOARD_ZOOM,
  DAY_PRECISION_PX,
  DEFAULT_WORKING_HOURS,
  WEEK_PRECISION_PX,
  buildTimeScale,
  clampZoom,
  hiddenNonWorking,
  normalizeWorkingHours,
  nowPosition,
  precisionOf,
  wheelZoom,
  zoomIn,
  zoomOut,
} from "./timeScale";

const d = (iso: string): Day => parseDay(iso) as Day;
const L = BOARD_ZOOM.sprintTimeline;

describe("precision and zoom", () => {
  it("picks the precision by px per day", () => {
    expect(DAY_PRECISION_PX).toBe(40);
    expect(WEEK_PRECISION_PX).toBe(8);
    expect([40, 39.9, 8, 7.9].map(precisionOf)).toEqual(["day", "week", "week", "month"]);
  });
  it("clamps, and a non-number is the default", () => {
    expect(clampZoom(1, L)).toBe(32);
    expect(clampZoom(9999, L)).toBe(640);
    expect(clampZoom("x", L)).toBe(64);
    expect(clampZoom(NaN, L)).toBe(64);
  });
  it("steps by 1.25 within the limits", () => {
    expect(zoomIn(64, L)).toBe(80);
    expect(zoomOut(80, L)).toBe(64);
    expect(zoomOut(32, L)).toBe(32);
    expect(zoomIn(640, L)).toBe(640);
  });
  it("a wheel notch of 100 is one step; the sign sets the direction", () => {
    expect(wheelZoom(64, L, -100)).toBeCloseTo(80);
    expect(wheelZoom(80, L, 100)).toBeCloseTo(64);
    expect(wheelZoom(64, L, 0)).toBe(64);
  });
  it("the planners' limits are 30..240 px a week", () => {
    expect(BOARD_ZOOM.releasePlanner.min * 7).toBeCloseTo(30);
    expect(BOARD_ZOOM.capacityPlanner.max * 7).toBeCloseTo(240);
  });
});

describe("working hours", () => {
  it("normalizes", () => {
    expect(normalizeWorkingHours({ start: "08:30", end: "16:00" })).toEqual({
      start: 510,
      end: 960,
    });
    expect(normalizeWorkingHours({ start: "8:00", end: "17:00" })).toEqual({
      start: 480,
      end: 1020,
    });
    for (const bad of [
      undefined,
      null,
      "09:00",
      {},
      { start: "25:00", end: "26:00" },
      { start: "09:00", end: "9am" },
      { start: "17:00", end: "09:00" },
      { start: "09:00", end: "09:00" },
      { start: 9, end: 17 },
    ])
      expect(normalizeWorkingHours(bad)).toEqual(DEFAULT_WORKING_HOURS);
  });
  it("places now inside today by the working hours, local time", () => {
    const day = (h: number, m = 0): Date => new Date(2026, 11, 23, h, m);
    const base = d("2026-12-23");
    expect(nowPosition(day(7))).toBe(base);
    expect(nowPosition(day(9))).toBe(base);
    expect(nowPosition(day(13))).toBe(base + 0.5);
    expect(nowPosition(day(17))).toBe(base + 1);
    expect(nowPosition(day(22))).toBe(base + 1);
    expect(nowPosition(day(10), { start: 480, end: 1080 })).toBeCloseTo(base + 2 / 10);
  });
  it("hides non-working weekdays and days off", () => {
    const hide = hiddenNonWorking([1, 2, 3, 4, 5], [d("2026-12-25")]);
    expect(hide(d("2026-12-19"))).toBe(true); // Saturday
    expect(hide(d("2026-12-21"))).toBe(false); // Monday
    expect(hide(d("2026-12-25"))).toBe(true); // day off
  });
});

describe("buildTimeScale", () => {
  const from = d("2026-11-26"); // Thursday
  const to = d("2026-12-09"); // Wednesday

  it("lays the days out", () => {
    const s = buildTimeScale({ from, to, pxPerDay: 50 });
    expect(s.precision).toBe("day");
    expect(s.width).toBe(14 * 50);
    expect(s.days).toHaveLength(14);
    expect(s.days[0]).toMatchObject({
      day: from,
      x: 0,
      w: 50,
      weekday: 4,
      monthStart: true,
      weekStart: true,
    });
    expect(s.days.filter((x) => x.weekStart).map((x) => x.weekday)).toEqual([4, 1, 1]);
    expect(s.days.filter((x) => x.monthStart).map((x) => x.day)).toEqual([from, d("2026-12-01")]);
  });
  it("x and dayAt, clamped and inverse", () => {
    const s = buildTimeScale({ from, to, pxPerDay: 50 });
    expect(s.x(from - 3)).toBe(0);
    expect(s.x(from + 1.5)).toBe(75);
    expect(s.x(to + 5)).toBe(s.width);
    expect(s.dayAt(75)).toBe(from + 1.5);
    expect(s.dayAt(-5)).toBe(from);
    expect(s.dayAt(1e6)).toBe(to + 1);
  });
  it("a hidden day has no width", () => {
    const s = buildTimeScale({
      from,
      to,
      pxPerDay: 50,
      hideDay: hiddenNonWorking([1, 2, 3, 4, 5], []),
    });
    expect(s.days).toHaveLength(10);
    expect(s.width).toBe(500);
    const sat = d("2026-11-28");
    const mon = d("2026-11-30");
    expect(s.x(sat + 0.5)).toBe(s.x(mon));
    expect(s.x(mon)).toBe(100);
    expect(s.dayAt(100)).toBe(mon);
    expect(s.dayAt(s.x(mon) + 25)).toBe(mon + 0.5);
  });
  it("Monday hidden: the week starts at its first visible day", () => {
    const s = buildTimeScale({
      from: d("2026-12-07"),
      to: d("2026-12-13"),
      pxPerDay: 50,
      hideDay: (x) => x === d("2026-12-07"),
    });
    expect(s.days.filter((x) => x.weekStart).map((x) => x.day)).toEqual([d("2026-12-08")]);
  });
  it("day labels, the month on the first of each month", () => {
    const s = buildTimeScale({ from, to, pxPerDay: 50 });
    expect(s.labels.slice(0, 5).map((l) => l.text)).toEqual([
      "Nov 26",
      "Fr 27",
      "Sa 28",
      "Su 29",
      "Mo 30",
    ]);
    expect(s.labels[5]).toMatchObject({ text: "Dec 1", x: 5 * 50, kind: "day" });
    expect(s.labels[6]?.text).toBe("We 2");
    expect(s.labels.at(-1)?.text).toBe("We 9");
  });
  it("week labels: the Monday, the month on the first of each month", () => {
    const s = buildTimeScale({ from, to, pxPerDay: 10 });
    expect(s.precision).toBe("week");
    expect(s.labels.map((l) => l.text)).toEqual(["Nov 26", "30", "Dec 7"]);
    expect(s.labels.map((l) => l.kind)).toEqual(["week", "week", "week"]);
  });
  it("month labels with the year on the first and on January", () => {
    const s = buildTimeScale({ from: d("2026-11-15"), to: d("2027-02-10"), pxPerDay: 2 });
    expect(s.precision).toBe("month");
    expect(s.labels.map((l) => l.text)).toEqual(["Nov 2026", "Dec", "Jan 2027", "Feb"]);
    expect(s.labels[1]?.x).toBe((d("2026-12-01") - d("2026-11-15")) * 2);
  });
  it("lines by precision", () => {
    const day = buildTimeScale({ from, to, pxPerDay: 50 });
    expect(day.lines).toHaveLength(14);
    expect(day.lines.filter((l) => l.kind === "week").map((l) => l.x)).toEqual([
      0,
      4 * 50,
      11 * 50,
    ]);
    const week = buildTimeScale({ from, to, pxPerDay: 10 });
    expect(week.lines.map((l) => l.kind)).toEqual(["week", "week", "week"]);
    const month = buildTimeScale({ from: d("2026-11-15"), to: d("2027-02-10"), pxPerDay: 2 });
    expect(month.lines.map((l) => l.kind)).toEqual(["month", "month", "month", "month"]);
  });
  it("is not shifted by a daylight-saving week (days are UTC numbers)", () => {
    const s = buildTimeScale({ from: d("2026-03-25"), to: d("2026-04-01"), pxPerDay: 50 });
    expect(s.days.map((x) => dayNum(x.day))).toEqual([25, 26, 27, 28, 29, 30, 31, 1]);
    expect(s.labels.map((l) => l.text)).toEqual([
      "Mar 25",
      "Th 26",
      "Fr 27",
      "Sa 28",
      "Su 29",
      "Mo 30",
      "Tu 31",
      "Apr 1",
    ]);
    expect(s.x(d("2026-03-30"))).toBe(5 * 50);
  });
  it("an empty range has no days", () => {
    const s = buildTimeScale({ from: 10, to: 9, pxPerDay: 50 });
    expect(s.width).toBe(0);
    expect(s.dayAt(5)).toBe(10);
  });
});

const dayNum = (day: Day): number => new Date(day * 86_400_000).getUTCDate();
