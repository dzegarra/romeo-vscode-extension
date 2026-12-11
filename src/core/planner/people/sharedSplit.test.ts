import { describe, expect, it } from "vitest";
import { parseDay } from "../dates";
import {
  applyPeriodEdits,
  capacityDiff,
  demandOf,
  type SplitSprint,
  type Period,
  pastAverage,
  periodStartOptions,
  readPeriods,
  totalsOf,
  withProposals,
  workingDayList,
  periodsOf,
  type TeamSprintRead,
  unplannedDays,
} from "./sharedSplit";

const d = (iso: string) => parseDay(iso)!;
const cap = (
  teamId: string,
  sprintId: string,
  start: string,
  end: string,
  people: Record<string, Record<string, number>>,
): TeamSprintRead => ({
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

describe("totals and periods (FR-001)", () => {
  it("sums a person's teams per working day, with each team's part, skipping weekends", () => {
    const caps = [
      cap("A", "A1", "2026-12-14", "2026-12-25", { juan: { Dev: 3 } }),
      cap("B", "B1", "2026-12-14", "2026-12-25", { juan: { Dev: 2, "": 1 } }),
    ];
    const t = totalsOf({ capacities: caps, from: FROM, to: d("2026-12-20") }).juan!;
    expect(Object.keys(t.byDay)).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
    ]);
    expect(t.byDay["2026-12-14"]).toEqual({
      hours: { Dev: 5, "": 1 },
      parts: { Dev: { A: 3, B: 2 }, "": { B: 1 } },
      proposed: false,
    });
    expect(readPeriods({ totals: t, from: FROM, to: TO })).toEqual([
      {
        start: "2026-12-14",
        end: "2026-12-18",
        hours: { Dev: 5, "": 1 },
        parts: { Dev: { A: 3, B: 2 }, "": { B: 1 } },
      },
    ]);
  });

  it("a person with no activity in a team's entry takes no part; 0 h does", () => {
    const caps = [cap("A", "A1", "2026-12-14", "2026-12-18", { ana: {}, pedro: { Dev: 0 } })];
    const t = totalsOf({ capacities: caps, from: FROM, to: TO });
    expect(t.ana).toBeUndefined();
    expect(t.pedro!.byDay["2026-12-14"]!.hours).toEqual({ Dev: 0 });
  });

  it("two cadences: 2-week team A and 3-week team C make periods at each boundary", () => {
    const caps = [
      cap("A", "A1", "2026-12-14", "2026-12-25", { juan: { Dev: 4 } }),
      cap("A", "A2", "2026-12-28", "2027-01-08", { juan: { Dev: 4 } }),
      cap("C", "C1", "2026-12-14", "2027-01-01", { juan: { Dev: 2 } }),
      cap("C", "C2", "2027-01-04", "2027-01-22", { juan: { Dev: 3 } }),
    ];
    const periods = readPeriods({
      totals: totalsOf({ capacities: caps, from: FROM, to: TO }).juan,
      from: FROM,
      to: TO,
    });
    expect(periods.map((p) => [p.start, p.end, p.hours.Dev])).toEqual([
      ["2026-12-14", "2027-01-01", 6],
      ["2027-01-04", "2027-01-08", 7],
    ]);
    expect(periods[0]!.parts).toEqual({ Dev: { A: 4, C: 2 } });
  });

  it("a gap with no entry splits periods", () => {
    const caps = [
      cap("A", "A1", "2026-12-14", "2026-12-15", { juan: { Dev: 4 } }),
      cap("A", "A2", "2026-12-17", "2026-12-18", { juan: { Dev: 4 } }),
    ];
    const periods = readPeriods({
      totals: totalsOf({ capacities: caps, from: FROM, to: TO }).juan,
      from: FROM,
      to: TO,
    });
    expect(periods.map((p) => [p.start, p.end])).toEqual([
      ["2026-12-14", "2026-12-15"],
      ["2026-12-17", "2026-12-18"],
    ]);
  });

  it("honours the team's working days", () => {
    expect(workingDayList(FROM, d("2026-12-20"), ["monday", "wednesday"]).map((x) => x)).toEqual([
      d("2026-12-14"),
      d("2026-12-16"),
    ]);
  });
});

describe("proposals (FR-002)", () => {
  it("a sprint with no entry takes the period before, marked proposed", () => {
    const caps = [cap("A", "A1", "2026-12-14", "2026-12-25", { juan: { Dev: 4 } })];
    const totals = totalsOf({ capacities: caps, from: FROM, to: TO }).juan;
    const byDay = withProposals({ totals, personId: "juan", from: FROM, to: TO });
    const periods = periodsOf(byDay, workingDayList(FROM, TO));
    expect(periods.map((p) => [p.start, p.end, p.hours.Dev, p.proposed ?? false])).toEqual([
      ["2026-12-14", "2026-12-25", 4, false],
      ["2026-12-28", "2027-01-08", 4, true],
    ]);
    expect(periods[1]!.parts).toEqual({ Dev: { A: 4 } });
  });

  it("with nothing in the release, averages the last 3 past sprints and names the member teams", () => {
    const past = [
      cap("A", "P1", "2026-10-05", "2026-10-16", { juan: { Dev: 2 } }),
      cap("A", "P2", "2026-10-19", "2026-10-30", { juan: { Dev: 4 } }),
      cap("A", "P3", "2026-11-02", "2026-11-13", { juan: { Dev: 6 } }),
      cap("A", "P4", "2026-11-16", "2026-11-27", { juan: { Dev: 8 } }),
    ];
    expect(pastAverage({ past, personId: "juan", today: FROM })!.hours).toEqual({ Dev: 6 });
    const byDay = withProposals({
      totals: undefined,
      personId: "juan",
      from: FROM,
      to: d("2026-12-18"),
      past,
      memberTeams: ["A", "B"],
    });
    expect(byDay["2026-12-14"]).toEqual({
      hours: { Dev: 6 },
      parts: { Dev: { A: 6, B: 0 } },
      proposed: true,
    });
  });

  it("past sprints that ended after today do not count; none means no proposal", () => {
    const past = [cap("A", "P1", "2026-12-07", "2026-12-18", { juan: { Dev: 2 } })];
    expect(pastAverage({ past, personId: "juan", today: FROM })).toBeUndefined();
    expect(
      withProposals({ totals: undefined, personId: "juan", from: FROM, to: TO, past }),
    ).toEqual({});
  });
});

describe("period edits (FR-003)", () => {
  const caps = [
    cap("A", "A1", "2026-12-14", "2026-12-25", { juan: { Dev: 4 } }),
    cap("A", "A2", "2026-12-28", "2027-01-08", { juan: { Dev: 5 } }),
  ];
  const read = readPeriods({
    totals: totalsOf({ capacities: caps, from: FROM, to: TO }).juan,
    from: FROM,
    to: TO,
  });
  const apply = (edits: Parameters<typeof applyPeriodEdits>[0]["edits"]) =>
    applyPeriodEdits({ periods: read, edits, from: FROM, to: TO }).map((p) => [
      p.start,
      p.end,
      p.hours.Dev,
    ]);

  it("adds a period from a sprint start over what it covers", () => {
    expect(
      apply([{ kind: "add", start: "2026-12-28", end: "2027-01-01", hours: { Dev: 0 } }]),
    ).toEqual([
      ["2026-12-14", "2026-12-25", 4],
      ["2026-12-28", "2027-01-01", 0],
      ["2027-01-04", "2027-01-08", 5],
    ]);
  });

  it("a 50% period crossing a sprint boundary is one period from the hours it replaces", () => {
    const out = applyPeriodEdits({
      periods: read,
      edits: [{ kind: "add", start: "2026-12-21", end: "2027-01-01", hours: { Dev: 2 } }],
      from: FROM,
      to: TO,
    });
    expect(out.map((p) => [p.start, p.end, p.hours.Dev, p.edited ?? false])).toEqual([
      ["2026-12-14", "2026-12-18", 4, false],
      ["2026-12-21", "2027-01-01", 2, true],
      ["2027-01-04", "2027-01-08", 5, false],
    ]);
  });

  it("a half-time period crossing sprint starts: each team sprint gets the average of its days", () => {
    const periods = applyPeriodEdits({
      periods: read,
      edits: [{ kind: "add", start: "2026-12-21", end: "2027-01-01", hours: { Dev: 2 } }],
      from: FROM,
      to: TO,
    });
    const sprints: SplitSprint[] = [
      cap("A", "A1", "2026-12-14", "2026-12-25", { juan: { Dev: 0 } }),
      cap("A", "A2", "2026-12-28", "2027-01-08", { juan: { Dev: 0 } }),
    ];
    const out = capacityDiff({ sprints, periods: { juan: periods }, today: FROM, to: TO });
    // A1: 5 days at 4 and 5 at 2 → 3. A2: 5 days at 2 and 5 at 5 → 3.5.
    expect(out.map((x) => [x.sprintId, x.new.activities.Dev])).toEqual([
      ["A1", 3],
      ["A2", 3.5],
    ]);
  });

  it("changes a period's hours and range", () => {
    expect(apply([{ kind: "change", start: "2026-12-14", hours: { Dev: 6 } }])).toEqual([
      ["2026-12-14", "2026-12-25", 6],
      ["2026-12-28", "2027-01-08", 5],
    ]);
    // Shortened: the days it gives up take the period before (none: empty).
    expect(
      apply([{ kind: "change", start: "2026-12-14", end: "2026-12-18", hours: { Dev: 6 } }]),
    ).toEqual([
      ["2026-12-14", "2026-12-18", 6],
      ["2026-12-28", "2027-01-08", 5],
    ]);
  });

  it("removing a period gives its days to the one before; the first one empties", () => {
    const withExtra = applyPeriodEdits({
      periods: read,
      edits: [
        { kind: "add", start: "2026-12-21", end: "2026-12-25", hours: { Dev: 1 } },
        { kind: "remove", start: "2026-12-21" },
      ],
      from: FROM,
      to: TO,
    });
    expect(withExtra.map((p) => [p.start, p.end, p.hours.Dev])).toEqual([
      ["2026-12-14", "2026-12-25", 4],
      ["2026-12-28", "2027-01-08", 5],
    ]);
    expect(apply([{ kind: "remove", start: "2026-12-14" }])).toEqual([
      ["2026-12-28", "2027-01-08", 5],
    ]);
  });

  it("offers only sprint starts of the person's teams", () => {
    expect(periodStartOptions({ capacities: caps, personId: "juan", from: FROM, to: TO })).toEqual([
      "2026-12-14",
      "2026-12-28",
    ]);
  });
});

describe("split and diff (FR-005–FR-007, FR-011)", () => {
  const split = (
    a: SplitSprint,
    b: SplitSprint,
    hours: Record<string, number>,
    extra: Partial<SplitSprint> = {},
  ) => {
    const sprints = [a, { ...b, ...extra }];
    const periods: Period[] = [{ start: "2026-12-14", end: "2026-12-25", hours }];
    return capacityDiff({ sprints, periods: { juan: periods }, today: FROM, to: TO });
  };
  const A = (items?: SplitSprint["items"], more: Partial<SplitSprint> = {}): SplitSprint => ({
    ...cap("A", "A1", "2026-12-14", "2026-12-25", { juan: { Dev: 1 } }),
    ...(items ? { items } : {}),
    ...more,
  });
  const B = (items?: SplitSprint["items"], more: Partial<SplitSprint> = {}): SplitSprint => ({
    ...cap("B", "B1", "2026-12-14", "2026-12-25", { juan: { Dev: 1 } }),
    ...(items ? { items } : {}),
    ...more,
  });
  const task = (id: number, amount: number, assignee?: string) => ({
    id,
    amount,
    activity: "Dev",
    category: "Proposed" as const,
    ...(assignee ? { assignee } : {}),
  });
  const values = (diffs: ReturnType<typeof capacityDiff>) =>
    diffs.map((x) => [x.teamId, x.new.activities]);

  it("Juan 6/2: 30 h of demand in A and 10 h in B split a total of 8", () => {
    const diffs = split(A([task(1, 30, "juan")]), B([task(2, 10, "juan")]), { Dev: 8 });
    expect(values(diffs)).toEqual([
      ["A", { Dev: 6 }],
      ["B", { Dev: 2 }],
    ]);
    expect(diffs[0]!.old.activities).toEqual({ Dev: 1 });
  });

  it("with no demand the split is equal and flagged", () => {
    const diffs = split(A([]), B([]), { Dev: 8 });
    expect(values(diffs)).toEqual([
      ["A", { Dev: 4 }],
      ["B", { Dev: 4 }],
    ]);
    expect(diffs[0]!.equalActivities).toEqual(["Dev"]);
  });

  it("Capacity Off (no items read) splits equally", () => {
    expect(values(split(A(), B(), { Dev: 8 }))).toEqual([
      ["A", { Dev: 4 }],
      ["B", { Dev: 4 }],
    ]);
  });

  it("a team day off in A gives that day to the other team", () => {
    const diffs = split(
      A(undefined, { teamDaysOff: [{ start: "2026-12-16", end: "2026-12-16" }] }),
      B(),
      { Dev: 8 },
    );
    // A: 9 days at 4; B: 9 days at 4 and the day off of A at 8 → 4.4.
    expect(values(diffs)).toEqual([
      ["A", { Dev: 4 }],
      ["B", { Dev: 4.4 }],
    ]);
  });

  it("an activity with no hours is written as 0 where the entry has it", () => {
    const a = cap("A", "A1", "2026-12-14", "2026-12-25", { juan: { Dev: 1, Design: 2 } });
    const diffs = split(a, B(), { Dev: 8, Design: 0 });
    expect(diffs[0]!.new.activities).toEqual({ Dev: 4, Design: 0 });
  });

  it("unassigned work is shared among the people with hours; work of people outside is nobody's", () => {
    const sprint: SplitSprint = {
      ...cap("A", "A1", "2026-12-14", "2026-12-25", { juan: { Dev: 1 }, pedro: { Dev: 1 } }),
    };
    const items = [task(1, 20), task(2, 5, "juan"), task(3, 99, "outside")];
    expect(demandOf({ sprint: { ...sprint, items }, personId: "juan", activity: "Dev" })).toBe(15);
  });

  it("skips sprints that cannot be written and reports the reason", () => {
    const diffs = split(A(), B(undefined, { leftOut: "projected" }), { Dev: 8 });
    const left = diffs.find((x) => x.leftOut);
    expect(left).toMatchObject({ teamId: "B", leftOut: "projected" });
    expect(left!.new).toEqual(left!.old);
    expect(diffs.find((x) => x.teamId === "A")!.new.activities).toEqual({ Dev: 8 });
  });
});

describe("unplannedDays (FR-020)", () => {
  const sprint = (c: SplitSprint): SplitSprint => c;
  const a = sprint(cap("A", "S1", "2026-12-14", "2026-12-18", { ana: { dev: 6 } }));
  const b = sprint(cap("A", "S2", "2026-12-21", "2026-12-25", {}));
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
    expect(run({ memberTeams: { ana: ["A"], bob: [] } }).byPerson.ana).toBeDefined();
    const full = sprint(cap("A", "S2", "2026-12-21", "2026-12-25", { ana: { dev: 6 } }));
    expect(run({ capacities: [a, full] })).toEqual({ byPerson: {}, count: 0 });
  });

  it("a proposal over a hole still counts as a hole; an edit fills it", () => {
    // withProposals would fill the days, but only read or edited values plan a day.
    expect(run().byPerson.ana).toHaveLength(1);
    const r = run({
      edits: { ana: [{ kind: "add", start: "2026-12-21", end: "2026-12-23", hours: { dev: 4 } }] },
    });
    expect(r.byPerson.ana).toEqual([{ start: "2026-12-24", end: "2026-12-25", sprintIds: ["S2"] }]);
  });

  it("a day off is not a hole and does not break a range", () => {
    const off: TeamSprintRead = {
      ...b,
      people: { ana: { activities: {}, daysOff: [] } },
    };
    const withOff = sprint({
      ...cap("A", "S1", "2026-12-14", "2026-12-18", { ana: { dev: 6 } }),
      people: {
        ana: { activities: { dev: 6 }, daysOff: [{ start: "2026-12-22", end: "2026-12-22" }] },
      },
    });
    const r = run({ capacities: [withOff, off] });
    expect(r.byPerson.ana).toEqual([{ start: "2026-12-21", end: "2026-12-25", sprintIds: ["S2"] }]);
    const r2 = run({ daysOffEdits: { ana: [{ start: "2026-12-21", end: "2026-12-25" }] } });
    expect(r2.count).toBe(0);
  });

  it("team days off and weekends are not working days", () => {
    const teamOff = sprint({ ...b, teamDaysOff: [{ start: "2026-12-24", end: "2026-12-25" }] });
    expect(run({ capacities: [a, teamOff] }).byPerson.ana?.[0]?.end).toBe("2026-12-23");
  });

  it("two cadences: a range names both sprints it crosses", () => {
    const c1 = sprint(cap("A", "S1", "2026-12-14", "2026-12-17", { ana: { dev: 6 } }));
    const c2 = sprint(cap("B", "T1", "2026-12-14", "2026-12-23", {}));
    const c3 = sprint(cap("A", "S2", "2026-12-18", "2026-12-25", {}));
    const r = run({ capacities: [c1, c2, c3], memberTeams: { ana: ["A", "B"], cy: ["B"] } });
    expect(r.byPerson.ana).toEqual([
      { start: "2026-12-18", end: "2026-12-25", sprintIds: ["T1", "S2"] },
    ]);
    expect(r.byPerson.cy?.[0]).toMatchObject({ start: "2026-12-14", sprintIds: ["T1"] });
    expect(r.count).toBe(2);
  });
});

describe("capacityDiff: join and leave (FR-018)", () => {
  const periods = [{ start: "2026-12-14", end: "2027-01-08", hours: { Dev: 4 } }];
  it("a joined person is written from nothing; a person who leaves is removed", () => {
    const sprint: SplitSprint = {
      ...cap("A", "A1", "2026-12-14", "2026-12-25", {
        ana: { Dev: 2 },
        cy: { "": 0 },
      }),
      joined: ["cy"],
      left: { bob: { activities: { Dev: 5 }, daysOff: [] } },
    };
    const out = capacityDiff({ sprints: [sprint], periods: { cy: periods }, today: FROM, to: TO });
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
    const sprint: SplitSprint = {
      ...cap("A", "A1", "2026-12-14", "2026-12-25", { cy: { "": 0 } }),
      joined: ["cy"],
    };
    const out = capacityDiff({ sprints: [sprint], periods: {}, today: FROM, to: TO });
    expect(out[0]?.new.activities).toEqual({ "": 0 });
    const kept = capacityDiff({
      sprints: [
        {
          ...cap("A", "A1", "2026-12-14", "2026-12-25", {}),
          left: { bob: { activities: { Dev: 5 }, daysOff: [] } },
          leftOut: "noDates",
        },
      ],
      periods: {},
      today: FROM,
      to: TO,
    });
    expect(kept[0]).toMatchObject({ leftOut: "noDates" });
    expect(kept[0]?.remove).toBeUndefined();
  });
});

describe("activity sets of every process (plan Check 7)", () => {
  // Activities are opaque keys: Agile and CMMI's list, Basic with none (""), an inherited custom one.
  const sets: Record<string, string[]> = {
    agile: ["Development", "Design", "Testing"],
    cmmi: ["Development", "Requirements", "Testing"],
    basic: [""],
    inherited: ["Development", "Architecture"],
  };
  for (const [name, activities] of Object.entries(sets)) {
    it(`${name}: 8 h per activity split 4 and 4 with no demand`, () => {
      const hours = Object.fromEntries(activities.map((a) => [a, 8]));
      const mk = (teamId: string): SplitSprint => ({
        ...cap(teamId, `${teamId}1`, "2026-12-14", "2026-12-25", { juan: hours }),
        items: [],
      });
      const diffs = capacityDiff({
        sprints: [mk("A"), mk("B")],
        periods: { juan: [{ start: "2026-12-14", end: "2026-12-25", hours }] },
        today: FROM,
        to: TO,
      });
      expect(diffs.map((x) => [x.teamId, x.new.activities])).toEqual([
        ["A", Object.fromEntries(activities.map((a) => [a, 4]))],
        ["B", Object.fromEntries(activities.map((a) => [a, 4]))],
      ]);
    });
  }
});
