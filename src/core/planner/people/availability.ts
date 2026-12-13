// Hours of a person in a sprint (035/FR-006): the Capacity page's activities × the working days that are
// neither team days off nor the person's own. Pure.
import type { DayRange } from "../../team/daysOff";
import { dayToIso, workingDaysBetween, type Day } from "../dates";

/** The working days of a person in a sprint, without double counting: sprint − teamOff − ownOff = worked. */
export interface DayCount {
  /** Working days in the range (from `fromToday` when set). */
  sprint: number;
  teamOff: number;
  /** Working days of the person's own days off that are not already team days off. */
  ownOff: number;
  worked: number;
  fromToday?: Day;
}

export interface Availability {
  person: string;
  team: string;
  sprint: string;
  /** Hours by activity; "" is the unassigned activity. */
  hours: Record<string, number>;
  daysOff: DayRange[];
  /** The days behind the hours (absent in old data). */
  days?: DayCount;
  /** Hours per day by activity, same keys as `hours` (absent in old data). */
  perDay?: Record<string, number>;
}

export interface CapacityMember {
  person: string;
  /** The Capacity page's activities of the person (`name: null` is unassigned). */
  activities: readonly { capacityPerDay: number; name?: string | null }[];
  daysOff: readonly DayRange[];
}

export interface SprintDays {
  path: string;
  start: Day;
  /** The last day, inclusive. */
  finish: Day;
}

const round1 = (value: number): number => Math.round(value * 10) / 10;

/**
 * The days a person works in the sprint. In the current sprint of Task hours only the days from `today` count
 * (`fromToday`); other sprints are whole. A range of days off only takes away the days it covers.
 */
export function workingDaysOf(input: {
  sprint: SprintDays;
  workingDays?: readonly string[];
  teamDaysOff: readonly DayRange[];
  daysOff: readonly DayRange[];
  fromToday?: Day;
}): number {
  const { sprint, fromToday } = input;
  const start = fromToday === undefined ? sprint.start : Math.max(sprint.start, fromToday);
  const ranges = [...input.teamDaysOff, ...input.daysOff].map((r) => ({
    start: r.start.slice(0, 10),
    end: r.end.slice(0, 10),
  }));
  return workingDaysBetween(start, sprint.finish, input.workingDays, ranges);
}

/** One person's availability in one sprint of one team. */
export function availabilityOf(input: {
  team: string;
  member: CapacityMember;
  sprint: SprintDays;
  workingDays?: readonly string[];
  teamDaysOff?: readonly DayRange[];
  fromToday?: Day;
}): Availability {
  const { member, sprint } = input;
  const base = {
    sprint,
    workingDays: input.workingDays,
    fromToday: input.fromToday,
  };
  const teamDaysOff = input.teamDaysOff ?? [];
  const days = workingDaysOf({ ...base, teamDaysOff, daysOff: member.daysOff });
  const whole = workingDaysOf({ ...base, teamDaysOff: [], daysOff: [] });
  const teamOff = whole - workingDaysOf({ ...base, teamDaysOff, daysOff: [] });
  const count: DayCount = {
    sprint: whole,
    teamOff,
    ownOff: whole - teamOff - days,
    worked: days,
    ...(input.fromToday === undefined ? {} : { fromToday: input.fromToday }),
  };
  const hours: Record<string, number> = {};
  const perDay: Record<string, number> = {};
  for (const a of member.activities) {
    const key = a.name ?? "";
    hours[key] = round1((hours[key] ?? 0) + a.capacityPerDay * days);
    perDay[key] = (perDay[key] ?? 0) + a.capacityPerDay;
  }
  return {
    person: member.person,
    team: input.team,
    sprint: sprint.path,
    hours,
    daysOff: member.daysOff.map((r) => ({ ...r })),
    days: count,
    perDay,
  };
}

/** All the hours of a person (every activity, the unassigned one too). */
export const totalHours = (a: Pick<Availability, "hours">): number =>
  round1(Object.values(a.hours).reduce((sum, h) => sum + h, 0));

/** The person's hours in one activity ("" is the unassigned one). */
export const hoursIn = (a: Pick<Availability, "hours">, activity: string): number =>
  a.hours[activity] ?? 0;

/** The team's hours in a sprint: every person, or only one activity. */
export function teamHours(list: readonly Availability[], activity?: string): number {
  return round1(
    list.reduce(
      (sum, a) => sum + (activity === undefined ? totalHours(a) : hoursIn(a, activity)),
      0,
    ),
  );
}

/** The days off of a person that fall in the sprint, as ISO days (for the meter's hover). */
export function daysOffIn(a: Pick<Availability, "daysOff">, sprint: SprintDays): string[] {
  const out = new Set<string>();
  for (const r of a.daysOff) {
    const from = Date.parse(r.start.slice(0, 10));
    const to = Date.parse(r.end.slice(0, 10));
    if (Number.isNaN(from) || Number.isNaN(to)) continue;
    for (let t = from, n = 0; t <= to && n < 366; t += 86_400_000, n++) {
      const iso = new Date(t).toISOString().slice(0, 10);
      if (iso >= dayToIso(sprint.start) && iso <= dayToIso(sprint.finish)) out.add(iso);
    }
  }
  return [...out].sort();
}
