import { describe, expect, it } from "vitest";
import { parseDay } from "../planner/dates";
import { axisScale, chosenSprints, spanDays, timelineRows } from "./boardRows";
import { buildAxis } from "./axis";
import type { IterationChoice } from "./types";

const it1 = (over: Partial<IterationChoice>): IterationChoice => ({
  id: "a",
  name: "Sprint 7",
  path: "P\\Sprint 7",
  team: "Web",
  start: "2026-11-16",
  finish: "2026-11-27",
  current: false,
  chosen: true,
  ...over,
});

describe("axisScale", () => {
  const input = {
    iterations: [{ id: "a", name: "S", start: "2026-11-16", finish: "2026-11-27" }],
    workingDays: [1, 2, 3, 4, 5],
    now: new Date(2026, 10, 25, 12),
  };
  it("has the days of the axis, index for index, weekends hidden", () => {
    const axis = buildAxis(input)!;
    const scale = axisScale(axis.days, 64)!;
    expect(scale.days.map((d) => d.day)).toEqual(axis.days.map((d) => parseDay(d.date)));
    expect(scale.width).toBe(axis.days.length * 64);
    expect(scale.days[3]?.x).toBe(3 * 64);
  });
  it("has the weekends too when the axis shows them", () => {
    const axis = buildAxis({ ...input, showWeekends: true })!;
    const scale = axisScale(axis.days, 64)!;
    expect(scale.days).toHaveLength(axis.days.length);
    expect(scale.days.map((d) => d.day)).toEqual(axis.days.map((d) => parseDay(d.date)));
  });
  it("has the days of a day off of the whole team hidden", () => {
    const axis = buildAxis({ ...input, daysOff: ["2026-11-18"] })!;
    const scale = axisScale(axis.days, 40)!;
    expect(scale.days).toHaveLength(axis.days.length);
    expect(scale.days.some((d) => d.day === parseDay("2026-11-18"))).toBe(false);
  });
  it("is undefined without days", () => {
    expect(axisScale([], 64)).toBeUndefined();
  });
  it("maps a span of indexes to days, the end being the day after the last", () => {
    const axis = buildAxis(input)!;
    const scale = axisScale(axis.days, 64)!;
    expect(spanDays(scale, 0, axis.days.length)).toEqual({
      from: parseDay(axis.days[0]!.date),
      to: parseDay(axis.days.at(-1)!.date)! + 1,
    });
    expect(spanDays(scale, 2, 3)).toEqual({
      from: parseDay(axis.days[2]!.date),
      to: parseDay(axis.days[2]!.date)! + 1,
    });
  });
});

describe("timelineRows", () => {
  it("takes the chosen, dated iterations once", () => {
    const list = [
      it1({}),
      it1({ team: "Api" }),
      it1({ id: "b", chosen: false }),
      it1({ id: "c", start: undefined }),
    ];
    expect(chosenSprints(list)).toHaveLength(1);
  });
  it("one row per cadence with the teams of its iterations; overlaps stack", () => {
    const rows = timelineRows(
      [
        it1({}),
        it1({ team: "Api" }),
        it1({
          id: "b",
          path: "P\\Other",
          name: "Other",
          start: "2026-11-23",
          finish: "2026-12-04",
        }),
      ],
      { merge: true },
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.teams).toEqual(["Web", "Api"]);
    expect(rows[0]?.lanes).toHaveLength(2);
  });
  it("ends each sprint on its last day", () => {
    const [row] = timelineRows([it1({})], { merge: true });
    const cell = row?.lanes[0]?.[0];
    expect(cell && cell.to).toBe(parseDay("2026-11-27")! + 1);
  });
});
