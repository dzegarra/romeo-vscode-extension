import { describe, expect, it } from "vitest";
import { parseDay } from "../dates";
import {
  sameHours,
  capacityDiff,
  currentSprintStart,
  dragActivities,
  dragSteps,
  removeActivity,
  repeatTargets,
  stepActivity,
  totalsOf,
  unplannedDays,
  workingDayList,
  type EditSprint,
  type RepeatSprint,
} from "./memberEdits";

const d = (iso: string) => parseDay(iso)!;
const cap = (
  teamId: string,
  sprintId: string,
  start: string,
  end: string,
  people: Record<string, Record<string, number>>,
): EditSprint => ({
  teamId,
  sprintId,
  start: d(start),
  end: d(end),
  people: Object.fromEntries(
    Object.entries(people).map(([p, activities]) => [p, { activities, daysOff: [] }]),
  ),
});

// Monday 2026-12-14 is the release's first day.
const FROM = d("2026-12-14");
const TO = d("2027-01-08");

describe("day totals (FR-001)", () => {
  it("sums a person's teams per working day, with each team's part, skipping weekends", () => {
    const caps = [
      cap("A", "A1", "2026-12-14", "2026-12-25", { juan: { Dev: 3 } }),
      cap("B", "B1", "2026-12-14", "2026-12-25", { juan: { Dev: 2, "": 1 } }),
    ];
    const t = totalsOf({ capacities: caps, from: FROM, to: d("2026-12-20") }).juan!;
    expect(Object.keys(t.byDay)).toHaveLength(5);
    expect(t.byDay["2026-12-14"]).toEqual({
      hours: { Dev: 5, "": 1 },
      parts: { Dev: { A: 3, B: 2 }, "": { B: 1 } },
    });
  });

  it("a person with no activity in a team's entry takes no part; 0 h does", () => {
    const caps = [cap("A", "A1", "2026-12-14", "2026-12-18", { ana: {}, pedro: { Dev: 0 } })];
    const t = totalsOf({ capacities: caps, from: FROM, to: TO });
    expect(t.ana).toBeUndefined();
    expect(t.pedro!.byDay["2026-12-14"]!.hours).toEqual({ Dev: 0 });
  });

  it("two cadences: the day adds the sprints that cover it", () => {
    const caps = [
      cap("A", "A1", "2026-12-14", "2026-12-25", { juan: { Dev: 4 } }),
      cap("A", "A2", "2026-12-28", "2027-01-08", { juan: { Dev: 4 } }),
      cap("C", "C1", "2026-12-14", "2027-01-01", { juan: { Dev: 2 } }),
    ];
    const by = totalsOf({ capacities: caps, from: FROM, to: TO }).juan!.byDay;
    expect(by["2026-12-21"]!.hours).toEqual({ Dev: 6 });
    expect(by["2026-12-29"]!.hours).toEqual({ Dev: 6 });
    expect(by["2027-01-04"]!.hours).toEqual({ Dev: 4 });
  });

  it("a team day off lowers that sprint's part on that day only", () => {
    const a = { ...cap("A", "A1", "2026-12-14", "2026-12-25", { juan: { Dev: 4 } }) };
    const c = {
      ...cap("C", "C1", "2026-12-14", "2027-01-01", { juan: { Dev: 2 } }),
      teamDaysOff: [{ start: "2026-12-24", end: "2026-12-25" }],
    };
    const by = totalsOf({ capacities: [a, c], from: FROM, to: TO }).juan!.byDay;
    expect(by["2026-12-24"]!.hours).toEqual({ Dev: 4 });
    expect(by["2026-12-23"]!.hours).toEqual({ Dev: 6 });
  });

  it("the person's days off (read, or typed instead) take the day away", () => {
    const a = cap("A", "A1", "2026-12-14", "2026-12-25", { juan: { Dev: 4 } });
    a.people.juan!.daysOff = [{ start: "2026-12-15", end: "2026-12-15" }];
    const by = totalsOf({ capacities: [a], from: FROM, to: TO }).juan!.byDay;
    expect(by["2026-12-15"]).toBeUndefined();
    const typed = totalsOf({
      capacities: [a],
      from: FROM,
      to: TO,
      daysOff: { juan: [{ start: "2026-12-16", end: "2026-12-16" }] },
    }).juan!.byDay;
    expect(typed["2026-12-15"]).toBeDefined();
    expect(typed["2026-12-16"]).toBeUndefined();
  });

  it("starts in the current sprint, from today", () => {
    const caps = [
      cap("A", "A0", "2026-11-30", "2026-12-11", { juan: { Dev: 4 } }),
      cap("A", "A1", "2026-12-14", "2026-12-25", { juan: { Dev: 4 } }),
      cap("C", "C1", "2026-12-09", "2026-12-29", { juan: { Dev: 2 } }),
    ];
    const today = d("2026-12-16");
    expect(currentSprintStart(caps, today)).toBe(d("2026-12-09"));
    const by = totalsOf({ capacities: caps, today, to: TO }).juan!.byDay;
    expect(Object.keys(by)[0]).toBe("2026-12-09");
    expect(by["2026-12-09"]!.hours).toEqual({ Dev: 6 });
    expect(by["2026-12-10"]).toBeDefined();
    expect(by["2026-12-01"]).toBeUndefined();
    expect(currentSprintStart(caps, d("2027-03-01"))).toBe(d("2027-03-01"));
  });

  it("honours the team's working days", () => {
    expect(workingDayList(FROM, d("2026-12-20"), ["Monday", "Wednesday"])).toEqual([
      d("2026-12-14"),
      d("2026-12-16"),
    ]);
  });
});

describe("steps and limits (FR-006, FR-007)", () => {
  it("a wheel notch changes the activity by 0.5 h", () => {
    expect(stepActivity({ Dev: 3, Doc: 1 }, "Dev", 1, 0.5)).toEqual({ Dev: 3.5, Doc: 1 });
    expect(stepActivity({ Dev: 3, Doc: 1 }, "Dev", -1, 0.5)).toEqual({ Dev: 2.5, Doc: 1 });
    expect(stepActivity({ Dev: 3 }, "Doc", -1, 0.5)).toBeUndefined();
  });

  it("a decrease stops at 0.5 h; Delete removes the activity", () => {
    expect(stepActivity({ Dev: 0.5, Doc: 1 }, "Dev", -1, 0.5)).toBeUndefined();
    expect(stepActivity({ Dev: 0.2, Doc: 1 }, "Dev", -1, 0.5)).toBeUndefined();
    expect(stepActivity({ Dev: 1, Doc: 1 }, "Dev", -2, 0.5)).toEqual({ Dev: 0.5, Doc: 1 });
    expect(removeActivity({ Dev: 3, Doc: 1 }, "Doc")).toEqual({ Dev: 3 });
    expect(removeActivity({ Dev: 3 }, "Doc")).toBeUndefined();
  });

  it("an activity with no name steps like any other", () => {
    expect(stepActivity({ "": 1, Dev: 2 }, "", 1, 0.5)).toEqual({ "": 1.5, Dev: 2 });
    expect(stepActivity({ "": 0.5 }, "", -1, 0.5)).toBeUndefined();
  });

  it("a drag moves hours between two activities and keeps the total", () => {
    const sum = (h: Record<string, number>) => Object.values(h).reduce((x, y) => x + y, 0);
    const out = dragActivities({ Dev: 4, Doc: 1 }, "Dev", "Doc", -1, 0.5);
    expect(out).toEqual({ Dev: 3.5, Doc: 1.5 });
    expect(sum(out)).toBe(5);
  });

  it("a drag stops when either activity would go below 0.5 h", () => {
    const h = { Dev: 4, Doc: 1 };
    expect(dragSteps([h], "Dev", "Doc", 5, 0.5)).toBe(1);
    expect(dragSteps([h], "Dev", "Doc", -20, 0.5)).toBe(-7);
    expect(dragSteps([h], "Dev", "Doc", 1, 0.5)).toBe(1);
  });

  it("with repeat, a drag stops when any target would hit the limit", () => {
    const origin = { Dev: 4, Doc: 3 };
    const tight = { Dev: 2, Doc: 1 };
    expect(dragSteps([origin, tight], "Dev", "Doc", 4, 0.5)).toBe(1);
    expect(dragSteps([origin, tight], "Dev", "Doc", -4, 0.5)).toBe(-3);
  });
});

describe("steps in days (048/FR-007)", () => {
  it("a notch changes the activity by 0.1 d, without float noise", () => {
    expect(stepActivity({ Dev: 0.2, Doc: 1 }, "Dev", 1, 0.1)).toEqual({ Dev: 0.3, Doc: 1 });
    expect(stepActivity({ Dev: 0.5 }, "Dev", -1, 0.1)).toEqual({ Dev: 0.4 });
    expect(stepActivity({ Dev: 0.3 }, "Dev", 3, 0.1)).toEqual({ Dev: 0.6 });
  });

  it("the smallest value is one step: 0.1 d", () => {
    expect(stepActivity({ Dev: 0.1, Doc: 1 }, "Dev", -1, 0.1)).toBeUndefined();
    expect(stepActivity({ Dev: 0.3, Doc: 1 }, "Dev", -5, 0.1)).toEqual({ Dev: 0.1, Doc: 1 });
  });

  it("a drag snaps to 0.1 d and stops at 0.1 d", () => {
    const h = { Dev: 0.7, Doc: 0.3 };
    expect(dragSteps([h], "Dev", "Doc", 5, 0.1)).toBe(2);
    expect(dragSteps([h], "Dev", "Doc", -20, 0.1)).toBe(-6);
    const out = dragActivities(h, "Dev", "Doc", 2, 0.1);
    expect(out).toEqual({ Dev: 0.9, Doc: 0.1 });
    expect(dragActivities({ Dev: 0.73, Doc: 0.3 }, "Dev", "Doc", 1, 0.1)).toEqual({
      Dev: 0.8,
      Doc: 0.2,
    });
  });

  it("a drag snaps to 0.5 h in hours", () => {
    expect(dragActivities({ Dev: 4.2, Doc: 1 }, "Dev", "Doc", 1, 0.5)).toEqual({
      Dev: 4.5,
      Doc: 0.5,
    });
  });
});

describe("sameHours", () => {
  it("a list saved unchanged is the same: 0 h and missing count alike", () => {
    expect(sameHours({ Development: 3, Testing: 0 }, { Development: 3 })).toBe(true);
    expect(sameHours({}, undefined)).toBe(true);
    expect(sameHours({ Development: 3 }, { Development: 2.5 })).toBe(false);
    expect(sameHours({ Development: 3 }, undefined)).toBe(false);
  });
});

describe("repeat on the same day (FR-009)", () => {
  const sprint = (
    teamId: string,
    sprintId: string,
    start: string,
    end: string,
    hours: Record<string, number>,
    readOnly = false,
  ): RepeatSprint => ({
    teamId,
    sprintId,
    start: d(start),
    end: d(end),
    hours,
    ...(readOnly ? { readOnly } : {}),
  });
  const sprints = [
    sprint("A", "A1", "2026-12-14", "2026-12-25", { Dev: 3, Doc: 1 }),
    sprint("B", "B1", "2026-12-14", "2026-12-25", { Dev: 2, Doc: 1 }),
    sprint("C", "C1", "2026-12-07", "2026-12-27", { Dev: 2 }),
    sprint("M", "M1", "2026-12-14", "2026-12-25", { Dev: 2 }, true),
    sprint("P", "P1", "2026-11-30", "2026-12-11", { Dev: 2 }),
    sprint("Z", "Z1", "2027-01-04", "2027-01-15", { Dev: 2 }),
  ];
  const run = (activities: string[], today = FROM) =>
    repeatTargets({
      sprints,
      origin: { teamId: "A", sprintId: "A1" },
      day: d("2026-12-16"),
      today,
      activities,
    });

  it("a wheel reaches the other sprints that cover the day and have the activity", () => {
    const r = run(["Dev"]);
    expect(r.targets.map((s) => s.sprintId)).toEqual(["B1", "C1"]);
    expect(r.skipped.map((s) => [s.sprint.sprintId, s.reason])).toEqual([["M1", "readOnly"]]);
  });

  it("a drag needs both activities; a sprint without one is skipped", () => {
    const r = run(["Dev", "Doc"]);
    expect(r.targets.map((s) => s.sprintId)).toEqual(["B1"]);
    expect(r.skipped.map((s) => [s.sprint.sprintId, s.reason])).toEqual([
      ["C1", "noActivity"],
      ["M1", "readOnly"],
    ]);
  });

  it("past sprints are skipped", () => {
    const r = repeatTargets({
      sprints,
      origin: { teamId: "A", sprintId: "A1" },
      day: d("2026-12-16"),
      today: d("2026-12-30"),
      activities: ["Dev"],
    });
    expect(r.targets).toEqual([]);
    expect(r.skipped.every((s) => s.reason === "past")).toBe(true);
  });

  it("works on an activity with no name", () => {
    const only = [
      sprint("A", "A1", "2026-12-14", "2026-12-25", { "": 1 }),
      sprint("B", "B1", "2026-12-14", "2026-12-25", { "": 2 }),
    ];
    const r = repeatTargets({
      sprints: only,
      origin: { teamId: "A", sprintId: "A1" },
      day: d("2026-12-16"),
      today: FROM,
      activities: [""],
    });
    expect(r.targets.map((s) => s.sprintId)).toEqual(["B1"]);
  });
});

describe("capacityDiff (FR-013)", () => {
  const A = () => cap("A", "A1", "2026-12-14", "2026-12-25", { juan: { Dev: 4, Doc: 1 } });
  const B = () => cap("B", "B1", "2026-12-14", "2026-12-25", { juan: { Dev: 2 } });

  it("writes the typed hours old -> new, only where they change", () => {
    const out = capacityDiff({
      sprints: [A(), B()],
      edits: { hours: { juan: { "A/A1": { Dev: 3.5, Doc: 1.5 }, "B/B1": { Dev: 2 } } } },
      today: FROM,
    });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      teamId: "A",
      old: { activities: { Dev: 4, Doc: 1 } },
      new: { activities: { Dev: 3.5, Doc: 1.5 } },
    });
  });

  it("an activity taken out of the typed list is removed; an empty list is 0 h of none", () => {
    const out = capacityDiff({
      sprints: [A(), B()],
      edits: { hours: { juan: { "A/A1": { Dev: 4 }, "B/B1": {} } } },
      today: FROM,
    });
    expect(out.map((x) => x.new.activities)).toEqual([{ Dev: 4 }, { "": 0 }]);
  });

  it("unchanged values write nothing, and a past sprint keeps its hours", () => {
    expect(
      capacityDiff({
        sprints: [A(), B()],
        edits: { hours: { juan: { "A/A1": { Dev: 4, Doc: 1 } } } },
        today: FROM,
      }),
    ).toEqual([]);
    expect(
      capacityDiff({
        sprints: [A()],
        edits: { hours: { juan: { "A/A1": { Dev: 1 } } } },
        today: d("2027-01-04"),
      }),
    ).toEqual([]);
  });

  it("skips sprints that cannot be written and reports the reason", () => {
    const out = capacityDiff({
      sprints: [A(), { ...B(), leftOut: "projected" }],
      edits: { hours: { juan: { "A/A1": { Dev: 8 }, "B/B1": { Dev: 8 } } } },
      today: FROM,
    });
    const left = out.find((x) => x.leftOut);
    expect(left).toMatchObject({ teamId: "B", leftOut: "projected" });
    expect(left!.new).toEqual(left!.old);
    expect(out.find((x) => x.teamId === "A")!.new.activities).toEqual({ Dev: 8 });
  });

  it("a joined person is written from nothing; a person who leaves is removed", () => {
    const sprint: EditSprint = {
      ...cap("A", "A1", "2026-12-14", "2026-12-25", { ana: { Dev: 2 }, cy: { "": 0 } }),
      joined: ["cy"],
      left: { bob: { activities: { Dev: 5 }, daysOff: [] } },
    };
    const out = capacityDiff({
      sprints: [sprint],
      edits: { hours: { cy: { "A/A1": { Dev: 4 } } } },
      today: FROM,
    });
    const cy = out.find((x) => x.personId === "cy");
    expect(cy?.old.activities).toEqual({});
    expect(cy?.new.activities).toEqual({ Dev: 4 });
    expect(out.find((x) => x.personId === "ana")).toBeUndefined();
    expect(out.find((x) => x.personId === "bob")).toMatchObject({
      remove: true,
      old: { activities: { Dev: 5 } },
      new: { activities: {}, daysOff: [] },
    });
  });

  it("a joined person with no hours is an entry at 0 h; a sprint left out keeps the leaver", () => {
    const joined: EditSprint = {
      ...cap("A", "A1", "2026-12-14", "2026-12-25", { cy: { "": 0 } }),
      joined: ["cy"],
    };
    expect(capacityDiff({ sprints: [joined], edits: { hours: {} }, today: FROM })[0]?.new).toEqual({
      activities: { "": 0 },
      daysOff: [],
    });
    const kept = capacityDiff({
      sprints: [
        {
          ...cap("A", "A1", "2026-12-14", "2026-12-25", {}),
          left: { bob: { activities: { Dev: 5 }, daysOff: [] } },
          leftOut: "noDates",
        },
      ],
      edits: { hours: {} },
      today: FROM,
    });
    expect(kept[0]).toMatchObject({ leftOut: "noDates" });
    expect(kept[0]?.remove).toBeUndefined();
  });

  it("four calendars: applied hours read back and applied again write nothing", () => {
    const sprints = [
      cap("A", "A6", "2026-12-14", "2026-12-25", { p: { Dev: 2 } }),
      cap("A", "A7", "2026-12-28", "2027-01-08", { p: { Dev: 2 } }),
      cap("C", "C4", "2026-12-14", "2027-01-01", { p: { Dev: 2 } }),
      cap("M", "M4", "2026-12-09", "2026-12-22", { p: { Dev: 2 } }),
    ];
    const edits = {
      hours: { p: { "A/A6": { Dev: 3 }, "C/C4": { Dev: 1.5 }, "M/M4": { Dev: 2.5 } } },
    };
    const first = capacityDiff({ sprints, edits, today: FROM });
    expect(first).toHaveLength(3);
    const next = sprints.map((s) => {
      const x = first.find((y) => y.teamId === s.teamId && y.sprintId === s.sprintId);
      return x ? { ...s, people: { p: { activities: x.new.activities, daysOff: [] } } } : s;
    });
    expect(capacityDiff({ sprints: next, edits, today: FROM })).toEqual([]);
  });
});

describe("activity sets of every process (plan Check 7)", () => {
  const sets: Record<string, string[]> = {
    agile: ["Development", "Design", "Testing"],
    cmmi: ["Development", "Requirements", "Testing"],
    basic: [""],
    inherited: ["Development", "Architecture"],
  };
  for (const [name, activities] of Object.entries(sets)) {
    it(`${name}: a drag keeps the total and a step on each activity is written as typed`, () => {
      const hours = Object.fromEntries(activities.map((a) => [a, 4]));
      const sprint = cap("A", "A1", "2026-12-14", "2026-12-25", { juan: hours });
      const next = stepActivity(hours, activities[0]!, 1, 0.5)!;
      const out = capacityDiff({
        sprints: [sprint],
        edits: { hours: { juan: { "A/A1": next } } },
        today: FROM,
      });
      expect(out[0]?.new.activities[activities[0]!]).toBe(4.5);
    });
  }
});

describe("unplannedDays (FR-020)", () => {
  const a = cap("A", "S1", "2026-12-14", "2026-12-18", { ana: { dev: 6 } });
  const b = cap("A", "S2", "2026-12-21", "2026-12-25", {});
  const run = (extra: Partial<Parameters<typeof unplannedDays>[0]> = {}) =>
    unplannedDays({
      capacities: [a, b],
      memberTeams: { ana: ["A"] },
      from: d("2026-12-14"),
      to: d("2026-12-25"),
      ...extra,
    });

  it("finds the days with no hours and names the sprint", () => {
    const r = run();
    expect(r.count).toBe(1);
    expect(r.byPerson.ana).toEqual([{ start: "2026-12-21", end: "2026-12-25", sprintIds: ["S2"] }]);
  });

  it("a person with hours everywhere has no hole", () => {
    const full = cap("A", "S2", "2026-12-21", "2026-12-25", { ana: { dev: 6 } });
    expect(run({ capacities: [a, full] })).toEqual({ byPerson: {}, count: 0 });
  });

  it("an edit fills a hole", () => {
    const withAna: EditSprint = { ...b, people: { ana: { activities: {}, daysOff: [] } } };
    const r = run({
      capacities: [a, { ...withAna, people: { ana: { activities: { "": 0 }, daysOff: [] } } }],
      hoursEdits: { ana: { "A/S2": { dev: 4 } } },
    });
    expect(r.count).toBe(0);
  });

  it("a day off is not a hole and does not break a range", () => {
    const off = cap("A", "S2", "2026-12-21", "2026-12-25", {});
    const withOff = cap("A", "S1", "2026-12-14", "2026-12-18", { ana: { dev: 6 } });
    withOff.people.ana!.daysOff = [{ start: "2026-12-22", end: "2026-12-22" }];
    expect(run({ capacities: [withOff, off] }).byPerson.ana).toEqual([
      { start: "2026-12-21", end: "2026-12-25", sprintIds: ["S2"] },
    ]);
    expect(run({ daysOffEdits: { ana: [{ start: "2026-12-21", end: "2026-12-25" }] } }).count).toBe(
      0,
    );
  });

  it("days off removed by an edit get their hours back: not a hole", () => {
    const withOff = cap("A", "S1", "2026-12-14", "2026-12-18", { ana: { dev: 6 } });
    withOff.people.ana!.daysOff = [{ start: "2026-12-17", end: "2026-12-18" }];
    expect(run({ capacities: [withOff], to: d("2026-12-18"), daysOffEdits: { ana: [] } })).toEqual({
      byPerson: {},
      count: 0,
    });
  });

  it("team days off and weekends are not working days", () => {
    const teamOff = { ...b, teamDaysOff: [{ start: "2026-12-24", end: "2026-12-25" }] };
    expect(run({ capacities: [a, teamOff] }).byPerson.ana?.[0]?.end).toBe("2026-12-23");
  });

  it("two cadences: a range names both sprints it crosses", () => {
    const c1 = cap("A", "S1", "2026-12-14", "2026-12-17", { ana: { dev: 6 } });
    const c2 = cap("B", "T1", "2026-12-14", "2026-12-23", {});
    const c3 = cap("A", "S2", "2026-12-18", "2026-12-25", {});
    const r = run({ capacities: [c1, c2, c3], memberTeams: { ana: ["A", "B"], cy: ["B"] } });
    expect(r.byPerson.ana).toEqual([
      { start: "2026-12-18", end: "2026-12-25", sprintIds: ["T1", "S2"] },
    ]);
    expect(r.byPerson.cy?.[0]).toMatchObject({ start: "2026-12-14", sprintIds: ["T1"] });
    expect(r.count).toBe(2);
  });
});
