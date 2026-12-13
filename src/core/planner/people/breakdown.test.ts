import { describe, expect, it } from "vitest";
import { availabilityOf, type CapacityMember, type SprintDays } from "./availability";
import { capacityBreakdown, activityBreakdown, type BreakdownData } from "./breakdown";
import { personMeter } from "./personMeter";
import { parseDay } from "../dates";

const day = (iso: string) => parseDay(iso) as number;
// Monday 2026-03-02 to Friday 2026-03-13: 10 working days.
const sprint: SprintDays = { path: "P\\S1", start: day("2026-03-02"), finish: day("2026-03-13") };
const range = (a: string, b = a) => ({ start: `${a}T00:00:00Z`, end: `${b}T00:00:00Z` });
const ann = (over: Partial<CapacityMember> = {}): CapacityMember => ({
  person: "ann",
  activities: [{ capacityPerDay: 6, name: "Dev" }],
  daysOff: [],
  ...over,
});
const meterSprint = { path: sprint.path, start: sprint.start, end: sprint.finish };
const data = (
  member: CapacityMember,
  extra: Partial<BreakdownData> = {},
  teamDaysOff: ReturnType<typeof range>[] = [],
): BreakdownData => ({
  availability: [availabilityOf({ team: "T", member, sprint, teamDaysOff })],
  loads: [],
  velocity: [],
  ...extra,
});

describe("capacityBreakdown", () => {
  it("multiplies out: 6 h/day, 10 days, 2 own days off = 48 h, full 60 h", () => {
    const d = data(ann({ daysOff: [range("2026-03-04", "2026-03-05")] }));
    const b = capacityBreakdown(d, "taskHours", ["ann"], "T", meterSprint);
    expect(b.days).toEqual({ sprint: 10, teamOff: 0, ownOff: 2, worked: 8 });
    expect(b.activities).toEqual([{ activity: "Dev", perDay: 6, hours: 48 }]);
    expect(b.total).toBe(48);
    expect(b.full).toBe(60);
    const m = personMeter(d, "taskHours", ["ann"], "T", meterSprint);
    expect(m.capacity).toEqual({ value: b.total, full: b.full });
  });

  it("counts a day off of both the team and the person once", () => {
    const d = data(ann({ daysOff: [range("2026-03-04", "2026-03-05")] }), {}, [
      range("2026-03-05"),
    ]);
    const b = capacityBreakdown(d, "taskHours", ["ann"], "T", meterSprint);
    expect(b.days).toEqual({ sprint: 10, teamOff: 1, ownOff: 1, worked: 8 });
    expect(b.days!.sprint - b.days!.teamOff - b.days!.ownOff).toBe(b.days!.worked);
    expect(b.total).toBe(48);
    expect(b.full).toBe(54);
  });

  it("has 0 days and 0 h when every day is off, without dividing by zero", () => {
    const d = data(ann({ daysOff: [range("2026-03-01", "2026-03-20")] }));
    const b = capacityBreakdown(d, "taskHours", ["ann"], "T", meterSprint);
    expect(b.days).toMatchObject({ worked: 0, ownOff: 10 });
    expect(b.total).toBe(0);
    expect(b.full).toBe(60);
  });

  it("counts from today in the current sprint", () => {
    const a = availabilityOf({
      team: "T",
      member: ann(),
      sprint,
      fromToday: day("2026-03-09"),
    });
    const b = capacityBreakdown(
      { availability: [a], loads: [], velocity: [] },
      "taskHours",
      ["ann"],
      "T",
      meterSprint,
    );
    expect(b.days).toMatchObject({ sprint: 5, worked: 5, fromToday: day("2026-03-09") });
    expect(b.total).toBe(30);
  });

  it("gives only the work when there are no hours on record", () => {
    const d: BreakdownData = {
      availability: [],
      loads: [
        {
          team: "T",
          sprint: sprint.path,
          item: { id: 1, assignee: "ann", category: "Proposed", amount: 5 },
        },
      ],
      velocity: [],
    };
    const b = capacityBreakdown(d, "taskHours", ["ann"], "T", meterSprint);
    expect(b.total).toBeUndefined();
    expect(b.days).toBeUndefined();
    expect(b.activities).toEqual([]);
    expect(b.work.notStarted).toBe(5);
  });

  it("gives only the work for a past sprint", () => {
    const b = capacityBreakdown(data(ann()), "taskHours", ["ann"], "T", meterSprint, {
      past: true,
    });
    expect(b).toMatchObject({ past: true, activities: [] });
    expect(b.total).toBeUndefined();
  });

  it("names the activities over their hours under perActivity", () => {
    const d = data(ann(), {
      loads: [
        {
          team: "T",
          sprint: sprint.path,
          item: {
            id: 1,
            assignee: "ann",
            activity: "Dev",
            category: "Active" as never,
            amount: 70,
          },
        },
      ],
    });
    const per = capacityBreakdown(d, "taskHours", ["ann"], "T", meterSprint, {
      activityCapacity: "perActivity",
    });
    expect(per.overIn).toEqual(["Dev"]);
    expect(capacityBreakdown(d, "taskHours", ["ann"], "T", meterSprint).overIn).toEqual([]);
  });

  it("converts to units by velocity share, and says why when it cannot", () => {
    const d = data(ann(), {
      conversion: { kind: "velocity", sprints: 3 },
      velocity: [{ team: "T", value: 20 }],
    });
    const b = capacityBreakdown(d, "pbiEstimates", ["ann"], "T", meterSprint);
    expect(b.units).toEqual({
      kind: "velocity",
      velocity: 20,
      teamHours: 60,
      value: 20,
      exact: 20,
    });
    const m = personMeter(d, "pbiEstimates", ["ann"], "T", meterSprint);
    expect(m.capacity?.value).toBe(20);
    const none = capacityBreakdown(
      { ...d, velocity: [] },
      "pbiEstimates",
      ["ann"],
      "T",
      meterSprint,
    );
    expect(none.units).toEqual({ kind: "none", reason: "noVelocity" });
  });

  it("converts to units by fixed ratio", () => {
    const d = data(ann(), {
      conversion: { kind: "ratio", unitsPerDay: 1, focus: 0.7, hoursPerDay: 8 },
    });
    const b = capacityBreakdown(d, "pbiEstimates", ["ann"], "T", meterSprint);
    expect(b.units).toEqual({
      kind: "ratio",
      hoursPerDay: 8,
      days: 7.5,
      unitsPerDay: 1,
      percent: 70,
      value: 5.3,
      exact: 5.25,
    });
    expect(personMeter(d, "pbiEstimates", ["ann"], "T", meterSprint).capacity?.value).toBe(5.3);
  });
});

describe("activityBreakdown", () => {
  const two = (): BreakdownData => ({
    availability: [
      availabilityOf({
        team: "T",
        member: ann({
          activities: [
            { capacityPerDay: 4, name: "Dev" },
            { capacityPerDay: 2, name: "Test" },
          ],
        }),
        sprint,
        teamDaysOff: [],
      }),
      availabilityOf({
        team: "T",
        member: ann({ person: "bob", activities: [{ capacityPerDay: 5, name: "Test" }] }),
        sprint,
        teamDaysOff: [],
      }),
    ],
    loads: [],
    velocity: [],
  });
  const sp = { path: sprint.path };

  it("lists the people with hours in the activity; total counts their total hours", () => {
    const b = activityBreakdown(two(), "taskHours", "T", sp, "Dev");
    expect(b.people).toEqual([{ person: "ann", activityHours: 40, totalHours: 60 }]);
    expect(b.hours).toBe(60);
    const t = activityBreakdown(two(), "taskHours", "T", sp, "Test");
    expect(t.people.map((p) => p.person)).toEqual(["ann", "bob"]);
    expect(t.hours).toBe(110);
  });

  it("perActivity counts the activity's own hours", () => {
    const b = activityBreakdown(two(), "taskHours", "T", sp, "Test", {
      activityCapacity: "perActivity",
    });
    expect(b.hours).toBe(70);
    expect(b.rule).toBe("perActivity");
  });

  it("converts the hours to units with the conversion", () => {
    const d = {
      ...two(),
      conversion: { kind: "ratio", unitsPerDay: 1, focus: 0.7, hoursPerDay: 8 } as const,
    };
    const b = activityBreakdown(d, "pbiEstimates", "T", sp, "Dev");
    expect(b.units).toBeGreaterThan(0);
    expect(b.unitSteps).toMatchObject({ kind: "ratio", value: b.units });
    expect(b.activityHours).toBe(40);
    expect(b.peopleHours).toBe(60);
    expect(activityBreakdown(two(), "pbiEstimates", "T", sp, "Dev").units).toBeUndefined();
  });
});
