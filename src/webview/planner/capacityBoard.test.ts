import { unitsOf, type CapacityUnits } from "../../core/planner/people/units.ts";
import { T } from "../../../design/data.ts";
import { capacityTone } from "../../core/planner/people/capacityTone.ts";
import { describe, expect, it } from "vitest";
import type { CapacityData, PlannerHostMessage } from "../plannerProtocol.ts";
import {
  CAPACITY_BY_PERSON,
  CAPACITY_BY_TEAM_ESTIMATES,
  CAPACITY_BY_TEAM_TASK_HOURS,
  CAPACITY_OFF,
} from "./capacityFixtures.ts";
import { TODAY, planModelOf } from "./fixtures.ts";
import { buildCapacityBoard } from "./capacityBoard.ts";

const of = (messages: PlannerHostMessage[]) => {
  const capacity = messages.find((m) => m.type === "capacity");
  if (capacity?.type !== "capacity") throw new Error("fixture");
  const { type: _t, ...data } = capacity;
  return { plan: planModelOf(messages).plan, capacity: data as CapacityData };
};
const build = (messages: PlannerHostMessage[], grouping: "team" | "person" = "team") =>
  buildCapacityBoard({
    ...of(messages),
    grouping,
    today: TODAY,
    open: new Set(),
    unassignedOpen: false,
  });

describe("capacity board (035/FR-001–FR-004)", () => {
  it("By team, estimates: activity groups with a thick bar, pool lane, no-activity count, level name in the mode", () => {
    const board = build(CAPACITY_BY_TEAM_ESTIMATES);
    expect(board.modeLabel).toBe(`${T.Pbi.name} estimates`);
    expect(board.unit).toBe("units");
    expect(board.axisRows).toHaveLength(2); // one row per cadence
    const names = board.groups.map((g) => g.name);
    expect(names).toContain("Team A");
    expect(names).toContain("Development");
    const dev = board.groups.find((g) => g.name === "Development");
    expect(dev?.meters?.length).toBeGreaterThan(0);
    expect(board.withoutActivity).toBeGreaterThan(0);
    expect(board.groups.some((g) => g.lanes.some((l) => l.pool))).toBe(true);
  });

  it("team column (051/FR-006): By team only; the sprint info is on the section; Off has no people count", () => {
    const withPeople = (messages: PlannerHostMessage[]) =>
      messages.map((m) =>
        m.type === "capacity"
          ? {
              ...m,
              participation: ["Sprint 42", "Sprint 43"].map((sprint) => ({
                teamId: "ta",
                team: "Team A",
                sprintId: sprint,
                sprint,
                taking: [{ person: "u2", hoursPerDay: 6 }],
                notTaking: [],
              })),
            }
          : m,
      );
    const board = build(withPeople(CAPACITY_BY_TEAM_ESTIMATES));
    expect(board.teamColumn).toBe(true);
    const team = board.groups.find((g) => g.name === "Team A");
    expect(team?.section).toBe(true);
    expect(team?.sub).toMatch(/people?$/);
    expect(team?.starts?.length).toBeGreaterThan(0);
    expect(team?.starts?.every((st) => st.w !== undefined && st.w > 0)).toBe(true);
    expect(team?.starts?.some((st) => st.people)).toBe(true);
    expect(build(CAPACITY_BY_TEAM_ESTIMATES, "person").teamColumn).toBe(false);
    const off = build(CAPACITY_OFF).groups.filter((g) => g.section);
    expect(off.length).toBeGreaterThan(0);
    expect(off.flatMap((g) => g.starts ?? []).some((st) => st.people)).toBe(false);
  });

  it("units (048): the estimate's short name in estimates, the time unit in Task hours", () => {
    const est = of(CAPACITY_BY_TEAM_ESTIMATES);
    const withUnits = (capacity: typeof est.capacity, units: CapacityUnits) =>
      buildCapacityBoard({
        plan: est.plan,
        capacity: capacity && { ...capacity, units },
        grouping: "team",
        today: TODAY,
        open: new Set(),
        unassignedOpen: false,
      });
    const named = unitsOf({
      estimateUnit: { plural: "story points", short: "pts" },
      conversion: { kind: "velocity", sprints: 3 },
      activityRules: [],
    });
    expect(withUnits(est.capacity, named).unit).toBe("pts");
    const days = of(CAPACITY_BY_TEAM_TASK_HOURS);
    const board = buildCapacityBoard({
      plan: days.plan,
      capacity: days.capacity && {
        ...days.capacity,
        units: unitsOf({
          timeUnit: "days",
          conversion: { kind: "velocity", sprints: 3 },
          activityRules: [],
        }),
      },
      grouping: "team",
      today: TODAY,
      open: new Set(),
      unassignedOpen: false,
    });
    expect(board.unit).toBe("d");
    expect(board.summary).toBe("Task hours · days off counted · activity days are a guide");
  });

  it("Axis: teams with the same sprint dates share a row, a badge each", () => {
    const { plan, capacity } = of(CAPACITY_BY_TEAM_ESTIMATES);
    const [first, ...rest] = plan.cadences;
    if (!first) throw new Error("fixture");
    const merged = { ...first, teams: plan.cadences.flatMap((c) => c.teams) };
    const board = buildCapacityBoard({
      plan: { ...plan, cadences: [merged] },
      capacity,
      grouping: "team",
      today: TODAY,
      open: new Set(),
      unassignedOpen: false,
    });
    expect(rest.length).toBeGreaterThan(0);
    expect(board.axisRows).toHaveLength(1);
    expect(board.axisRows[0]?.teams).toEqual(merged.teams);
  });

  it("By team, Task hours: meters in hours on the people's sprints", () => {
    const board = build(CAPACITY_BY_TEAM_TASK_HOURS);
    expect(board.unit).toBe("h");
    expect(board.modeLabel).toBe("Task hours");
    expect(board.summary).toBe("Task hours · days off counted · activity hours are a guide");
    const lane = board.groups.flatMap((g) => g.lanes).find((l) => l.label.name === "You");
    const meter = lane?.cells.find((c) => c.meter)?.meter;
    expect(meter?.unit).toBe("h");
    expect(meter?.capacity).toBe(40);
    expect(meter?.done).toBe(6);
  });

  it("folds activity groups (051/FR-001): no lanes built, stale keys ignored, empty groups have no toggle", () => {
    const plain = build(CAPACITY_BY_TEAM_TASK_HOURS);
    const dev = plain.groups.find((g) => g.name === "Development");
    expect(dev?.lanes.length).toBeGreaterThan(0);
    expect(dev?.folded).toBe(false);
    expect(dev?.onToggle).toBeDefined();
    const toggled: string[] = [];
    const board = buildCapacityBoard({
      ...of(CAPACITY_BY_TEAM_TASK_HOURS),
      grouping: "team",
      today: TODAY,
      open: new Set(),
      unassignedOpen: false,
      folded: new Set([dev?.key ?? "", "Gone team|Gone"]),
      onToggleFold: (key) => toggled.push(key),
    });
    const folded = board.groups.find((g) => g.key === dev?.key);
    expect(folded?.folded).toBe(true);
    expect(folded?.lanes).toEqual([]);
    expect(folded?.meters).toEqual(dev?.meters); // numbers do not change
    expect(folded?.sub).toBe(dev?.sub);
    expect(board.groups.filter((g) => g.folded)).toHaveLength(1);
    // Folded lanes build no lane key and no drop lane.
    for (const lane of dev?.lanes ?? []) expect(board.dropLanes.has(lane.key)).toBe(false);
    folded?.onToggle?.();
    expect(toggled).toEqual([dev?.key]);
    // A group with no lanes has nothing to fold: folded is false, no toggle.
    for (const g of plain.groups.filter((x) => !x.section && x.lanes.length === 0))
      expect(g.onToggle).toBeUndefined();
    expect(board.note).toBeUndefined();
  });

  it("folds people (051/FR-002, FR-003): meters stay, no lanes, per view", () => {
    const base = {
      ...of(CAPACITY_BY_PERSON),
      grouping: "person" as const,
      today: TODAY,
      open: new Set<string>(),
      unassignedOpen: false,
    };
    const plain = buildCapacityBoard(base);
    const u2 = plain.groups.find((g) => g.name === "User 2");
    expect(u2?.lanes.length).toBeGreaterThan(0);
    expect(u2?.folded).toBe(false);
    const toggled: string[] = [];
    const board = buildCapacityBoard({
      ...base,
      folded: new Set(["User 2", "u2", "gone"]),
      onToggleFold: (k) => toggled.push(k),
    });
    const f = board.groups.find((g) => g.name === "User 2");
    expect(f?.folded).toBe(true);
    expect(f?.lanes).toEqual([]);
    expect(f?.meters).toEqual(u2?.meters);
    for (const lane of u2?.lanes ?? []) expect(board.dropLanes.has(lane.key)).toBe(false);
    f?.onToggle?.();
    expect(toggled).toHaveLength(1);
    expect(toggled[0]).not.toBe("");
    // Another view's folds do not apply: By team ignores person keys.
    const team = buildCapacityBoard({
      ...of(CAPACITY_BY_TEAM_TASK_HOURS),
      grouping: "team",
      today: TODAY,
      open: new Set(),
      unassignedOpen: false,
      folded: new Set(toggled),
    });
    expect(team.groups.some((g) => g.folded)).toBe(false);
  });

  it("By person: a section per person with the aggregate bar, Unassigned last", () => {
    const board = build(CAPACITY_BY_PERSON, "person");
    const u2 = board.groups.find((g) => g.name === "User 2");
    expect(u2?.lanes.map((l) => l.label.name)).toEqual(["Team A", "Team B"]);
    expect(u2?.meters?.length).toBeGreaterThan(2); // split at the teams' sprint boundaries
    expect(board.groups.at(-1)?.name).toBe("Unassigned");
    expect(board.unassigned).toBe(2);
  });

  it("tone (051/FR-005): set on By person meters only, as the green rule says", () => {
    const person = build(CAPACITY_BY_PERSON, "person");
    const meters = [
      ...person.groups.flatMap((g) => g.meters ?? []).map((m) => m.meter),
      ...person.groups.flatMap((g) =>
        g.lanes.flatMap((l) => l.cells.flatMap((c) => c.meter ?? [])),
      ),
    ];
    expect(meters.length).toBeGreaterThan(0);
    for (const m of meters) {
      expect(m.tone).toBe(capacityTone(m));
    }
    const team = build(CAPACITY_BY_PERSON, "team");
    const all = team.groups.flatMap((g) => [
      ...(g.meters ?? []).map((m) => m.meter),
      ...g.lanes.flatMap((l) => l.cells.flatMap((c) => c.meter ?? [])),
    ]);
    expect(all.some((m) => m.tone !== undefined)).toBe(false);
  });

  it("Off: no meters, bars or pools; a note while no people are known", () => {
    const board = build(CAPACITY_OFF);
    expect(board.modeLabel).toBeUndefined();
    expect(board.summary).toBeUndefined();
    expect(board.groups.flatMap((g) => g.meters ?? [])).toEqual([]);
    expect(board.groups.flatMap((g) => g.lanes).filter((l) => l.pool)).toEqual([]);
    // The plan's assignees give the lanes, with their cards and no meter.
    const lanes = board.groups.flatMap((g) => g.lanes);
    expect(lanes.map((l) => l.label.name)).toContain("User 2");
    expect(lanes.flatMap((l) => l.cells.flatMap((c) => c.items)).length).toBeGreaterThan(0);
    expect(lanes.flatMap((l) => l.cells).filter((c) => c.meter)).toEqual([]);
    expect(board.noVelocity).toEqual([]);
  });

  it("names the teams without a velocity", () => {
    const data = of(CAPACITY_BY_TEAM_ESTIMATES);
    const board = buildCapacityBoard({
      plan: data.plan,
      capacity: {
        ...data.capacity,
        conversion: { kind: "velocity", sprints: 3 },
        velocity: [{ team: "Team B" }, { team: "Team A", value: 14 }],
      },
      grouping: "team",
      today: TODAY,
      open: new Set(),
      unassignedOpen: false,
    });
    expect(board.noVelocity).toEqual(["Team B"]);
  });

  it("places cards by the team's own sprint name when the cadence's name is merged", () => {
    const { plan, capacity } = of(CAPACITY_BY_PERSON);
    const merged = {
      ...plan,
      cadences: plan.cadences.map((c) => ({
        ...c,
        sprints: c.sprints.map((s, i) => ({
          ...s,
          name: `Merged ${String(i)}`,
          teamNames: Object.fromEntries(c.teams.map((t) => [t, s.name])),
        })),
      })),
    };
    const board = buildCapacityBoard({
      plan: merged,
      capacity,
      grouping: "person",
      today: TODAY,
      open: new Set(),
      unassignedOpen: false,
    });
    const un = board.groups.find((g) => g.name === "Unassigned");
    const ids = un?.lanes.flatMap((l) => l.cells.flatMap((c) => c.items.map((i) => i.id))) ?? [];
    expect(ids.sort((a, b) => a - b)).toEqual([1219, 1310]);
    expect(board.axisRows[0]?.columns[0]?.label).toBe("Merged 0");
  });

  it("the Unassigned lanes and the pool lanes carry their cards, and the counts agree", () => {
    const person = build(CAPACITY_BY_PERSON, "person");
    const un = person.groups.find((g) => g.name === "Unassigned");
    const ids = un?.lanes.flatMap((l) => l.cells.flatMap((c) => c.items.map((i) => i.id))) ?? [];
    expect(ids.sort((a, b) => a - b)).toEqual([1219, 1310]);
    expect(un?.sub).toBe("2 items");
    const cols = un?.lanes.flatMap((l) => l.cells.map((c) => c.col)) ?? [];
    expect(new Set(cols).size).toBe(cols.length / (un?.lanes.length ?? 1)); // one col per cell of a lane

    const team = build(CAPACITY_BY_TEAM_ESTIMATES);
    const pool = team.groups.find((g) => g.name === "No activity");
    const pooled = pool?.lanes.flatMap((l) => l.cells.flatMap((c) => c.items.map((i) => i.id)));
    expect(pooled?.sort((a, b) => a - b)).toEqual([1219]);
    expect(pool?.sub).toBe("1 unassigned");
  });

  describe("PBI estimates: activity groups, pools and the no-capacity warning (035/FR-010, FR-013, FR-014)", () => {
    const withActivity = (
      perActivity = true,
      u2NoHours = false,
      u3Hours: Record<string, number> = { Design: 16 },
    ) => {
      const data = of(CAPACITY_BY_TEAM_ESTIMATES);
      const hours = (person: string, sprint: string, h: Record<string, number>) => ({
        person,
        team: "Team A",
        sprint: `Project\\${sprint}`,
        hours: h,
        daysOff: [],
      });
      return buildCapacityBoard({
        plan: data.plan,
        capacity: {
          ...data.capacity,
          ...(perActivity ? { activityCapacity: "perActivity" as const } : {}),
          activities: ["Design", "Development"],
          // The tag rule UI -> Design gave 1211 and 1219 their activity; the others are Development.
          itemActivities: {
            "1204": "Development",
            "1207": "Development",
            "1211": "Design",
            "1219": "Design",
          },
          availability: [
            ...data.capacity.availability.filter((a) => a.team !== "Team A"),
            ...["Sprint 42", "Sprint 43", "Sprint 44"].flatMap((s) => [
              hours("you", s, { Development: 40 }),
              hours("u2", s, u2NoHours ? {} : { Development: 60 }),
              hours("u3", s, u3Hours),
            ]),
          ],
        },
        grouping: "team",
        today: TODAY,
        open: new Set(),
        unassignedOpen: false,
      });
    };
    const cards = (board: ReturnType<typeof withActivity>) =>
      board.groups.flatMap((g) => g.lanes.flatMap((l) => l.cells.flatMap((c) => c.items)));

    it("warns when the assignee has no hours in the item's activity", () => {
      const board = withActivity();
      const byId = new Map(cards(board).map((i) => [i.id, i]));
      expect(byId.get(1211)?.noCapacity).toBe("Design"); // User 2 has only Development hours
      expect(byId.get(1204)?.noCapacity).toBeUndefined();
      expect(byId.get(1204)?.activity).toBe("Development");
    });

    it("total (FR-022): no-capacity only when the assignee has no hours at all in the sprint", () => {
      const noCap = (perActivity: boolean, noHours = false) =>
        new Map(cards(withActivity(perActivity, noHours)).map((i) => [i.id, i])).get(1211)
          ?.noCapacity;
      expect(noCap(false)).toBeUndefined(); // User 2 has Development hours: a guide
      expect(noCap(false, true)).toBe("Design");
      expect(noCap(true)).toBe("Design");
    });

    it("total (FR-022): the pool's free room counts a person's whole capacity less their whole load", () => {
      const room = (perActivity: boolean) =>
        withActivity(perActivity, false, { Design: 16, Development: 24 })
          .groups.find((g) => g.key === "Team A|Design")
          ?.lanes.find((l) => l.pool)?.label.lines?.[0]?.text;
      expect(room(false)).toMatch(/free room of \d/);
      expect(room(false)).not.toBe(room(true));
    });

    it("total (FR-022): an activity's bar is never red, against the people's total hours", () => {
      const bars = (perActivity: boolean) =>
        withActivity(perActivity).groups.find((g) => g.key === "Team A|Design")?.meters ?? [];
      const loaded = (perActivity: boolean) => bars(perActivity).find((m) => m.meter.planned === 3);
      // Design: 16h of User 3 at 8h/day, 1 unit/day: 3 units against 2 is over per activity only.
      expect(loaded(true)?.meter.neverOver).toBeUndefined();
      expect(loaded(false)?.meter.neverOver).toBe(true);
      expect(loaded(false)?.meter.tip).not.toMatch(/short/);
    });

    it("an unassigned item sits in its activity's pool, with the free room in the label", () => {
      const board = withActivity();
      const design = board.groups.find((g) => g.key === "Team A|Design");
      const pool = design?.lanes.find((l) => l.pool);
      expect(pool?.cells.flatMap((c) => c.items.map((i) => i.id))).toEqual([1219]);
      expect(pool?.label.name).toBe("Design pool");
      expect(pool?.label.lines?.[0]?.text).toMatch(/^Unassigned · free room of \d/);
    });

    it("an activity's bar sets its items against the converted hours", () => {
      const design = withActivity().groups.find((g) => g.key === "Team A|Design");
      // 16h at 8h a day, 1 unit a day: Sprint 43 has 1219 (3) against 2.
      const bar = design?.meters?.find((m) => m.meter.planned === 3);
      expect(bar?.meter.capacity).toBe(2);
      expect(bar?.meter.planned).toBe(3);
      expect(bar?.meter.noRoom).toBe(false);
    });

    it("the No activity group has the Capacity page action", () => {
      const calls: [string, string][] = [];
      const data = of(CAPACITY_BY_TEAM_ESTIMATES);
      const board = buildCapacityBoard({
        plan: data.plan,
        // User 2 has no hours in any activity: they land in No activity.
        capacity: {
          ...data.capacity,
          availability: data.capacity.availability.map((a) =>
            a.person === "u2" ? { ...a, hours: {} } : a,
          ),
        },
        grouping: "team",
        today: TODAY,
        open: new Set(),
        unassignedOpen: false,
        onOpenCapacityPage: (team, sprint) => calls.push([team, sprint]),
      });
      const group = board.groups.find((g) => g.name === "No activity");
      expect(group?.action?.text).toBe("Open Capacity page");
      group?.action?.onClick();
      expect(calls).toHaveLength(1);
      expect(calls[0]?.[0]).toBe("Team A");
    });
  });

  describe("Task hours: activity bars and the current sprint (035/FR-006, FR-007, FR-013)", () => {
    const hours = (extra: CapacityData["loads"] = [], perActivity = false) => {
      const data = of(CAPACITY_BY_TEAM_TASK_HOURS);
      return buildCapacityBoard({
        plan: data.plan,
        capacity: {
          ...data.capacity,
          loads: [...data.capacity.loads, ...extra],
          ...(perActivity ? { activityCapacity: "perActivity" as const } : {}),
        },
        grouping: "team",
        today: TODAY,
        open: new Set(),
        unassignedOpen: false,
      });
    };
    const task = (
      id: number,
      activity: string,
      amount: number,
      assignee?: string,
    ): CapacityData["loads"][number] => ({
      team: "Team A",
      sprint: "Project\\Sprint 42",
      item: { id, activity, amount, category: "Proposed", ...(assignee ? { assignee } : {}) },
    });
    const bar = (b: ReturnType<typeof hours>, name: string, col = 0) =>
      b.groups.find((g) => g.name === name && g.meters)?.meters?.[col]?.meter;

    it("has no pool lane and one bar per activity against its members' hours", () => {
      const b = hours([], true);
      expect(b.groups.flatMap((g) => g.lanes).filter((l) => l.pool)).toEqual([]);
      const dev = bar(b, "Development");
      expect(dev?.capacity).toBe(130); // you 40 + User 2 60 + User 3 30, Sprint 42
      expect(dev?.unit).toBe("h");
      expect(dev?.done).toBe(6);
    });

    it("counts an unassigned Task in the activity bar, never in a person's meter", () => {
      const before = bar(hours(), "Development");
      const b = hours([task(9100, "Development", 10)]);
      expect(bar(b, "Development")?.planned).toBe((before?.planned ?? 0) + 10);
      const lane = b.groups.flatMap((g) => g.lanes).find((l) => l.label.name === "You");
      const base = hours()
        .groups.flatMap((g) => g.lanes)
        .find((l) => l.label.name === "You");
      expect(lane?.cells[0]?.meter).toEqual(base?.cells[0]?.meter);
    });

    it("total (FR-022): an activity bar is against the total hours of its people, never red", () => {
      const dev = bar(hours(), "Development");
      expect(dev?.capacity).toBe(160);
      expect(dev?.neverOver).toBe(true);
      expect(bar(hours([], true), "Development")?.neverOver).toBeUndefined();
    });

    it("draws an activity nobody has against 0h", () => {
      const b = hours([task(9101, "Design", 8)]);
      const design = bar(b, "Design");
      expect(design?.capacity).toBe(0);
      expect(design?.noRoom).toBe(true);
      expect(design?.planned).toBe(8);
    });

    it("marks a person over in an activity only with perActivity", () => {
      const over = [task(9102, "Testing", 20, "u3")]; // User 3 has 30 h of Testing... and 20 here fits
      const tight = [task(9103, "Testing", 45, "u3")];
      const meterOf3 = (b: ReturnType<typeof hours>) =>
        b.groups.flatMap((g) => g.lanes).find((l) => l.label.name === "User 3")?.cells[0]?.meter;
      expect(meterOf3(hours(over, true))?.over).toBeUndefined();
      expect(meterOf3(hours(tight, false))?.over).toBeUndefined();
      expect(meterOf3(hours(tight, true))?.over).toBe(true);
    });

    it("says how many days are left on the current sprint only", () => {
      const starts = hours().groups.find((g) => g.name === "Team A")?.starts ?? [];
      const notes = starts.map((s) => s.note);
      expect(notes.filter(Boolean)).toHaveLength(1);
      expect(notes.find(Boolean)).toMatch(/^\d+ days left$/);
      expect(starts.find((s) => s.note)?.noteTitle).toMatch(/^\d+ of 10 working days left$/);
    });
  });

  it("Axis: dates start at the earliest sprint and carry today (the Now line)", () => {
    const board = build(CAPACITY_BY_TEAM_TASK_HOURS);
    const xs = board.axisRows.flatMap((row) => row.columns.map((c) => c.x ?? 0));
    expect(Math.min(...xs)).toBe(0);
    expect(board.axisDates.today).toBe(TODAY);
    expect(board.axisDates.end).toBeGreaterThanOrEqual(board.axisDates.start);
    expect(board.axisRows.some((r) => r.columns.some((c) => c.current))).toBe(true);
  });

  it("Past sprints: meters are marked past, never over; the current one is not", () => {
    const { plan, capacity } = of(CAPACITY_BY_TEAM_TASK_HOURS);
    const today = Math.max(...plan.cadences.flatMap((c) => c.sprints.map((s) => s.end))) + 1;
    const board = buildCapacityBoard({
      plan,
      capacity,
      grouping: "team",
      today,
      open: new Set(),
      unassignedOpen: false,
    });
    const meters = board.groups.flatMap((g) => [
      ...g.lanes.flatMap((l) => l.cells.flatMap((c) => (c.meter ? [c.meter] : []))),
      ...(g.meters ?? []).map((m) => m.meter),
    ]);
    expect(meters.length).toBeGreaterThan(0);
    expect(meters.every((m) => m.past === true)).toBe(true);
    // Today inside the sprints: some meters are not past
    const now = build(CAPACITY_BY_TEAM_TASK_HOURS);
    const nowMeters = now.groups.flatMap((g) =>
      g.lanes.flatMap((l) => l.cells.flatMap((c) => (c.meter ? [c.meter] : []))),
    );
    expect(nowMeters.some((m) => m.past !== true)).toBe(true);
  });

  it("Past sprints: no 'No capacity' warning on the cards", () => {
    const { plan, capacity } = of(CAPACITY_BY_TEAM_ESTIMATES);
    const run = (today: number) =>
      buildCapacityBoard({
        plan,
        capacity,
        grouping: "team",
        today,
        open: new Set(),
        unassignedOpen: false,
      })
        .groups.flatMap((g) => g.lanes.flatMap((l) => l.cells.flatMap((c) => c.items)))
        .filter((i) => i.noCapacity !== undefined).length;
    const far = Math.max(...plan.cadences.flatMap((c) => c.sprints.map((s) => s.end))) + 1;
    expect(run(far)).toBe(0);
  });
});
