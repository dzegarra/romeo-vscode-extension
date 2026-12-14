import { describe, expect, it } from "vitest";
import {
  conversionDetails,
  conversionDiffs,
  convertValue,
  defaultHoursPerDay,
  parseHoursPerDay,
  settingsAfter,
  suggestedDirection,
  taskConversions,
} from "./unitConversion";

const DAY_OFF = { start: "2026-12-14", end: "2026-12-15" };

describe("convertValue", () => {
  it("divides or multiplies by the hours per day, to the nearest step of the new unit", () => {
    expect(convertValue(6, "toDays", 8)).toBe(0.8);
    expect(convertValue(0.75, "toHours", 8)).toBe(6);
    expect(convertValue(7.5, "toDays", 7.5)).toBe(1);
    expect(convertValue(1, "toDays", 3)).toBe(0.3);
    expect(convertValue(0.3, "toHours", 8)).toBe(2.5);
    expect(convertValue(0.4, "toHours", 7)).toBe(3);
    expect(convertValue(1.2, "toHours", 7.5)).toBe(9);
  });
});

describe("parseHoursPerDay", () => {
  it("takes a number in (0, 24], a comma as decimal mark", () => {
    expect(parseHoursPerDay("8")).toBe(8);
    expect(parseHoursPerDay(" 7,5 ")).toBe(7.5);
    expect(parseHoursPerDay("0")).toBeUndefined();
    expect(parseHoursPerDay("25")).toBeUndefined();
    expect(parseHoursPerDay("")).toBeUndefined();
    expect(parseHoursPerDay("abc")).toBeUndefined();
  });
});

describe("defaults", () => {
  const base = { conversion: { kind: "velocity", sprints: 3 } as const, activityRules: [] };
  it("prefills the daily target in hours, else 8", () => {
    expect(defaultHoursPerDay(undefined)).toBe(8);
    expect(defaultHoursPerDay({ ...base, dailyTarget: 7 })).toBe(7);
    expect(defaultHoursPerDay({ ...base, timeUnit: "days", dailyTarget: 1 })).toBe(8);
  });
  it("suggests the direction away from the time unit", () => {
    expect(suggestedDirection(undefined)).toBe("toDays");
    expect(suggestedDirection({ ...base, timeUnit: "days" })).toBe("toHours");
  });
});

describe("conversionDiffs", () => {
  it("converts every activity, the unassigned one too, and keeps the days off", () => {
    const diffs = conversionDiffs(
      [
        {
          teamId: "t",
          sprintId: "s",
          people: { ana: { activities: { Dev: 6, "": 2 }, daysOff: [DAY_OFF] } },
        },
      ],
      "toDays",
      8,
    );
    expect(diffs).toEqual([
      {
        teamId: "t",
        sprintId: "s",
        personId: "ana",
        old: { activities: { Dev: 6, "": 2 }, daysOff: [DAY_OFF] },
        new: { activities: { Dev: 0.8, "": 0.3 }, daysOff: [DAY_OFF] },
      },
    ]);
  });

  it("gives no diff for a person at 0 or not taking part", () => {
    const diffs = conversionDiffs(
      [
        {
          teamId: "t",
          sprintId: "s",
          people: {
            zero: { activities: { Dev: 0 }, daysOff: [] },
            off: { activities: {}, daysOff: [DAY_OFF] },
          },
        },
      ],
      "toHours",
      8,
    );
    expect(diffs).toEqual([]);
  });
});

describe("taskConversions", () => {
  it("converts each Task once and skips an empty or 0 Remaining Work", () => {
    expect(
      taskConversions(
        [
          { id: 1, rev: 3, title: "A", remaining: 4 },
          { id: 1, rev: 3, title: "A", remaining: 4 },
          { id: 2, rev: 1, title: "B" },
          { id: 3, rev: 1, title: "C", remaining: 0 },
        ],
        "toDays",
        8,
      ),
    ).toEqual([{ id: 1, rev: 3, title: "A", from: 4, to: 0.5 }]);
  });
});

describe("settingsAfter", () => {
  const base = { conversion: { kind: "velocity", sprints: 3 } as const, activityRules: [] };
  it("sets days and converts the daily target", () => {
    expect(settingsAfter({ ...base, dailyTarget: 8 }, "toDays", 8)).toEqual({
      ...base,
      timeUnit: "days",
      dailyTarget: 1,
    });
  });
  it("back to hours drops the time unit (hours is the default)", () => {
    expect(settingsAfter({ ...base, timeUnit: "days", dailyTarget: 1 }, "toHours", 7.5)).toEqual({
      ...base,
      dailyTarget: 7.5,
    });
    expect(settingsAfter({ ...base, timeUnit: "days" }, "toHours", 8)).toEqual(base);
  });
});

describe("conversionDetails", () => {
  it("lists each activity and Task, old and new", () => {
    const md = conversionDetails({
      direction: "toDays",
      hoursPerDay: 8,
      diffs: [
        {
          teamId: "t",
          sprintId: "s",
          personId: "ana",
          old: { activities: { Dev: 6 }, daysOff: [] },
          new: { activities: { Dev: 0.8 }, daysOff: [] },
        },
      ],
      tasks: [{ id: 7, rev: 1, title: "a|b", from: 4, to: 0.5 }],
      team: () => "Team",
      sprint: () => "Sprint 1",
      person: () => "Ana",
      remainingField: "Microsoft.VSTS.Scheduling.RemainingWork",
    });
    expect(md).toContain("| Team | Sprint 1 | Ana | Dev | 6 h | 0.8 d |");
    expect(md).toContain("| 7 | a\\|b | 4 h | 0.5 d |");
  });

  it("says when the process has no Remaining Work field", () => {
    const md = conversionDetails({
      direction: "toHours",
      hoursPerDay: 8,
      diffs: [],
      tasks: [],
      team: (x) => x,
      sprint: (_t, x) => x,
      person: (x) => x,
    });
    expect(md).toContain("no Remaining Work field");
  });
});
