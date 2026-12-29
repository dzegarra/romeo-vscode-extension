// The steps behind a person's capacity in a sprint (047/FR-004, FR-005, FR-006): working days, hours per day by
// activity, the total, the conversion to units and the work against it. The meter takes its numbers from here too,
// so the card and the meter cannot disagree. Pure.
import { samePath } from "../../sprints/paths";
import {
  teamHours,
  totalHours,
  workingDaysOf,
  type Availability,
  type DayCount,
} from "./availability";
import { ratioSteps, unitsOfHours, velocitySteps } from "./conversion";
import { meterOf, type LoadItem } from "./load";
import type { CapacityMode, Conversion } from "./settings";

/** What the breakdown reads (the meter's data, structurally). */
export interface BreakdownData {
  availability: readonly Availability[];
  loads: readonly { team: string; sprint: string; item: LoadItem }[];
  conversion?: Conversion;
  velocity: readonly { team: string; value?: number }[];
}

export type UnitSteps =
  | {
      kind: "velocity";
      velocity: number;
      teamHours: number;
      value: number;
      /** `value` before its one rounding. */
      exact: number;
    }
  | {
      kind: "ratio";
      hoursPerDay: number;
      days: number;
      unitsPerDay: number;
      percent: number;
      value: number;
      /** `value` before its one rounding. */
      exact: number;
    }
  | { kind: "none"; reason: "noVelocity" | "noTeamHours" };

export interface CapacityBreakdown {
  person: string;
  /** The person's key, when `person` is the name to show. */
  personId?: string;
  team: string;
  sprint: string;
  days?: DayCount;
  activities: { activity: string; perDay: number; hours: number }[];
  total?: number;
  /** Hours before the person's own days off (the hatched part is full − total). */
  full?: number;
  rule: "total" | "perActivity";
  /** Activities whose open work is above their hours (only under `perActivity`). */
  overIn: string[];
  units?: UnitSteps;
  work: { done: number; inProgress: number; notStarted: number; notEstimated: number };
  past?: boolean;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

const availabilityOfSprint = (
  data: BreakdownData,
  team: string,
  path: string,
): readonly Availability[] =>
  data.availability.filter((a) => a.team === team && samePath(a.sprint, path));

/** The steps that turn `hours` into estimate units in a sprint of `team` (the conversion must be set). */
function unitStepsOf(
  data: BreakdownData,
  team: string,
  sprintAvailability: readonly Availability[],
  hours: number,
): UnitSteps {
  const c = data.conversion as Conversion;
  if (c.kind === "ratio") {
    const r = ratioSteps(hours, c);
    return {
      kind: "ratio",
      hoursPerDay: c.hoursPerDay,
      days: r.days,
      unitsPerDay: c.unitsPerDay,
      percent: round1(c.focus * 100),
      value: r.unitsRounded,
      exact: r.units,
    };
  }
  const velocity = data.velocity.find((v) => v.team === team)?.value;
  const v = velocitySteps(hours, {
    hours: teamHours(sprintAvailability),
    ...(velocity === undefined ? {} : { velocity }),
  });
  return v
    ? {
        kind: "velocity",
        velocity: v.velocity,
        teamHours: v.teamHours,
        value: v.unitsRounded,
        exact: v.units,
      }
    : { kind: "none", reason: velocity === undefined ? "noVelocity" : "noTeamHours" };
}

/**
 * The breakdown of `person` (every key they may be recorded under) in `sprint` of `team`. `sprint.start` and `end`
 * are the days of the sprint, used only when the availability has no day count. A past sprint has no capacity
 * (`options.past`): only the work is given.
 */
export function capacityBreakdown(
  data: BreakdownData,
  mode: CapacityMode,
  person: readonly string[],
  team: string,
  sprint: { path: string; start?: number; end?: number },
  options: { activityCapacity?: "total" | "perActivity"; past?: boolean } = {},
): CapacityBreakdown {
  const rule = options.activityCapacity ?? "total";
  const inSprint = (a: Availability): boolean => a.team === team && samePath(a.sprint, sprint.path);
  const availability = options.past
    ? undefined
    : data.availability.find((a) => inSprint(a) && person.includes(a.person));
  const items = data.loads
    .filter(
      (l) =>
        l.team === team &&
        samePath(l.sprint, sprint.path) &&
        l.item.assignee !== undefined &&
        person.includes(l.item.assignee),
    )
    .map((l) => l.item);
  const m = meterOf(items, undefined, mode === "taskHours" ? "h" : "");
  const out: CapacityBreakdown = {
    person: availability?.person ?? person[0] ?? "",
    team,
    sprint: sprint.path,
    activities: [],
    rule,
    overIn: [],
    work: {
      done: m.done,
      inProgress: m.inProgress,
      notStarted: m.notStarted,
      notEstimated: m.notEstimated,
    },
    ...(options.past ? { past: true } : {}),
  };
  if (!availability) return out;

  let days = availability.days;
  if (!days && sprint.start !== undefined && sprint.end !== undefined) {
    const range = { path: sprint.path, start: sprint.start, finish: sprint.end };
    const whole = workingDaysOf({ sprint: range, teamDaysOff: [], daysOff: [] });
    const worked = workingDaysOf({ sprint: range, teamDaysOff: [], daysOff: availability.daysOff });
    days = { sprint: whole, teamOff: 0, ownOff: whole - worked, worked };
  }
  const total = totalHours(availability);
  const activities = Object.entries(availability.hours).map(([activity, hours]) => ({
    activity,
    perDay: availability.perDay?.[activity] ?? 0,
    hours,
  }));
  let full = total;
  if (days) {
    const back = days.worked + days.ownOff;
    if (availability.perDay) {
      full = round1(Object.values(availability.perDay).reduce((sum, p) => sum + p * back, 0));
    } else if (days.worked > 0) {
      full = round1((total * back) / days.worked);
    }
  }
  if (rule === "perActivity" && mode === "taskHours") {
    for (const a of activities) {
      const open = meterOf(
        items.filter((i) => (i.activity ?? "") === a.activity),
        undefined,
        "h",
      );
      if (open.inProgress + open.notStarted > a.hours) out.overIn.push(a.activity);
    }
  }
  out.activities = activities;
  out.total = total;
  out.full = full;
  if (days) out.days = days;

  if (mode === "pbiEstimates" && data.conversion) {
    out.units = unitStepsOf(data, team, availabilityOfSprint(data, team, sprint.path), total);
  }
  return out;
}

export interface ActivityBreakdown {
  activity: string;
  team: string;
  sprint: string;
  rule: "total" | "perActivity";
  /** The people with hours in the activity: their hours in it and their total hours. */
  people: { person: string; personId?: string; activityHours: number; totalHours: number }[];
  /** The hours the bar is against: the activity's hours (`perActivity`) or the total of those people (`total`). */
  hours: number;
  /** The activity's hours of those people, and their total hours (the two columns; their sums). */
  activityHours: number;
  peopleHours: number;
  /** PBI estimates with a conversion: `hours` in units; none otherwise. */
  units?: number;
  /** The steps behind `units`. */
  unitSteps?: UnitSteps;
  work: { done: number; inProgress: number; notStarted: number; notEstimated: number };
}

/**
 * The breakdown of an activity's bar in `sprint` of `team`: the people with hours in `activity` and the hours the bar is
 * against (as the board's `barHours`). `items` are the activity's items (the caller picks them by activity).
 */
export function activityBreakdown(
  data: BreakdownData,
  mode: CapacityMode,
  team: string,
  sprint: { path: string },
  activity: string,
  options: { activityCapacity?: "total" | "perActivity"; items?: readonly LoadItem[] } = {},
): ActivityBreakdown {
  const rule = options.activityCapacity ?? "total";
  const same = data.availability.filter((a) => a.team === team && samePath(a.sprint, sprint.path));
  const people = same
    .filter((a) => (a.hours[activity] ?? 0) > 0)
    .map((a) => ({
      person: a.person,
      activityHours: a.hours[activity] ?? 0,
      totalHours: totalHours(a),
    }));
  const hours =
    rule === "perActivity"
      ? same.reduce((n, a) => n + (a.hours[activity] ?? 0), 0)
      : people.reduce((n, p) => n + p.totalHours, 0);
  let units: number | undefined;
  let unitSteps: UnitSteps | undefined;
  if (mode === "pbiEstimates" && data.conversion) {
    unitSteps = unitStepsOf(data, team, same, hours);
    const velocity = data.velocity.find((v) => v.team === team)?.value;
    const u = unitsOfHours(data.conversion, hours, {
      hours: teamHours(same),
      ...(velocity === undefined ? {} : { velocity }),
    });
    if (u !== undefined) units = round1(u);
  }
  const m = meterOf([...(options.items ?? [])], undefined, mode === "taskHours" ? "h" : "");
  return {
    activity,
    team,
    sprint: sprint.path,
    rule,
    people,
    hours,
    activityHours: people.reduce((n, p) => n + p.activityHours, 0),
    peopleHours: people.reduce((n, p) => n + p.totalHours, 0),
    ...(units === undefined ? {} : { units }),
    ...(unitSteps === undefined ? {} : { unitSteps }),
    work: {
      done: m.done,
      inProgress: m.inProgress,
      notStarted: m.notStarted,
      notEstimated: m.notEstimated,
    },
  };
}
