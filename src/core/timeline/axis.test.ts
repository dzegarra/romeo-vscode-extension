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
    expect(axis?.days.map((d) => d.date)).toHaveLength(10);
    expect(axis?.days[0]?.label).toBe("Mo 9");
    expect(axis?.days.filter((d) => d.weekStart).map((d) => d.date)).toEqual(["2026-11-16"]);
    expect(axis?.weekends).toBe(false);
  });

  it("no margin after for a past iteration, +2 working days while one is current", () => {
    const past = buildAxis({
      iterations: [s1],
      workingDays: WEEK,
      now: at(2026, 12, 1),
    });
    expect(past?.after).toBe(0);
    expect(past?.now).toBeUndefined();
    const live = buildAxis({
      iterations: [s1],
      workingDays: WEEK,
      now: at(2026, 11, 16),
    });
    expect(live?.after).toBe(2);
    expect(live?.days.at(-1)?.date).toBe("2026-11-24");
    expect(live?.days.at(-1)?.after).toBe(true);
  });

  it("now sits inside its day; weekend moments move to the next working day", () => {
    const axis = buildAxis({
      iterations: [s1],
      workingDays: WEEK,
      now: at(2026, 11, 11, 12),
    });
    expect(axis?.now).toBeCloseTo(2.5, 1);
    expect(axisPosition(at(2026, 11, 14).getTime(), axis?.days ?? [])).toBe(5);
  });

  it("one day before only for an earlier PR", () => {
    const base = { iterations: [s1], workingDays: WEEK, now: at(2027, 1, 1) };
    expect(buildAxis(base)?.before).toBe(0);
    expect(buildAxis({ ...base, earliestMs: at(2026, 11, 10).getTime() })?.before).toBe(0);
    const early = buildAxis({ ...base, earliestMs: at(2026, 11, 5).getTime() });
    expect(early?.before).toBe(1);
    expect(early?.days[0]?.date).toBe("2026-11-06");
  });

  it("gap days between iterations are flagged; brackets cover each iteration", () => {
    const axis = buildAxis({
      iterations: [s2, s1],
      workingDays: WEEK,
      now: at(2027, 1, 1),
    });
    const gaps = axis?.days.filter((d) => d.gap).map((d) => d.date);
    expect(gaps).toEqual(["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27"]);
    expect(axis?.brackets.map((b) => [b.iterationId, b.from, b.to, b.lane])).toEqual([
      ["a", 0, 10, 0],
      ["b", 15, 20, 0],
    ]);
  });

  it("overlapping iterations stack in lanes", () => {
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
    expect(axis?.brackets.map((b) => b.lane)).toEqual([0, 1]);
    expect(axis?.days.some((d) => d.gap)).toBe(false);
  });

  it("showWeekends adds shaded day columns; margins still count working days", () => {
    const axis = buildAxis({
      iterations: [s1],
      workingDays: WEEK,
      now: at(2026, 11, 16),
      showWeekends: true,
    });
    expect(axis?.days).toHaveLength(12 + 4);
    expect(axis?.days.find((d) => d.date === "2026-11-14")?.dayOff).toBe(true);
    expect(axis?.days.find((d) => d.date === "2026-11-14")?.weekStart).toBe(false);
    expect(axis?.days.filter((d) => d.after && !d.dayOff)).toHaveLength(2);
    expect(axis?.weekends).toBe(true);
  });

  it("a day off of the whole team is a weekend: no column, a moment on it moves on (015 US4)", () => {
    const base = { iterations: [s1], workingDays: WEEK, now: at(2027, 1, 1) };
    const axis = buildAxis({ ...base, daysOff: ["2026-11-11"] });
    expect(axis?.days).toHaveLength(9);
    expect(axis?.days.some((d) => d.date === "2026-11-11")).toBe(false);
    expect(axisPosition(at(2026, 11, 11).getTime(), axis?.days ?? [])).toBe(2);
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
    expect(axis?.days).toHaveLength(12);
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

describe("buildAxis merged sprints (022)", () => {
  const a = { id: "a", name: "Team 1 Sprint 3", start: "2026-11-09", finish: "2026-11-20" };
  const b = { id: "b", name: "Team 2 Sprint 3", start: "2026-11-09", finish: "2026-11-20" };
  it("one bracket with the shared label and the full names, one lane", () => {
    const axis = buildAxis({
      iterations: [a, b],
      workingDays: WEEK,
      now: at(2026, 11, 12),
      mergeSprints: true,
    });
    expect(axis?.brackets).toHaveLength(1);
    expect(axis?.brackets[0]).toMatchObject({
      name: "Sprint 3",
      lane: 0,
      current: true,
      names: ["Team 1 Sprint 3", "Team 2 Sprint 3"],
    });
  });
  it("off: stacked brackets", () => {
    const axis = buildAxis({ iterations: [a, b], workingDays: WEEK, now: at(2027, 1, 1) });
    expect(axis?.brackets.map((x) => [x.name, x.lane])).toEqual([
      ["Team 1 Sprint 3", 0],
      ["Team 2 Sprint 3", 1],
    ]);
  });
});

describe("buildAxis unique sprint labels (046)", () => {
  const r = (id: string, label: string, start: string, finish: string) => ({
    id,
    name: "Sprint 6",
    label,
    start,
    finish,
  });
  const run = (mergeSprints: boolean, same: boolean) =>
    buildAxis({
      iterations: [
        r("a", "R1 / Sprint 6", "2026-11-16", "2026-11-27"),
        r(
          "b",
          "R2 / Sprint 6",
          same ? "2026-11-16" : "2026-11-23",
          same ? "2026-11-27" : "2026-12-04",
        ),
      ],
      workingDays: WEEK,
      now: at(2027, 1, 1),
      mergeSprints,
    });
  it("different dates: bracket names are the unique labels", () => {
    expect(run(true, false)?.brackets.map((b) => b.name)).toEqual([
      "R1 / Sprint 6",
      "R2 / Sprint 6",
    ]);
  });
  it("same dates merged: Sprint 6, tooltip lists both", () => {
    const b = run(true, true)?.brackets;
    expect(b).toHaveLength(1);
    expect(b?.[0]?.name).toBe("Sprint 6");
    expect(b?.[0]?.names).toEqual(["R1 / Sprint 6", "R2 / Sprint 6"]);
  });
  it("merge off: each sprint keeps its label", () => {
    expect(run(false, true)?.brackets.map((b) => b.name)).toEqual([
      "R1 / Sprint 6",
      "R2 / Sprint 6",
    ]);
  });
});
