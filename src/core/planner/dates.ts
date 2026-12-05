// Calendar days of the release planner. A day is the UTC day number (days since 1970-01-01), so
// plain integers: x = (day - start) * px, ranges compare with `<`. Pure (constitution I, VI).
import { workingDaysLeft, type DateRange } from "../sprints/workingDays";

export type Day = number;

const DAY_MS = 86_400_000;

export const DEFAULT_WORKING_DAYS: readonly string[] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
];

// PLANNER-76: Azure DevOps stores a date as the UTC time of the setter's local midnight
// (`2025-03-23T23:00:00Z` is March 24 for someone in Warsaw), so the day is the NEAREST UTC midnight.
/** The day a date value means; undefined for a missing or invalid one. */
export function nearestDay(value: unknown): Day | undefined {
  if (typeof value !== "string") return undefined;
  const time = Date.parse(value);
  return Number.isNaN(time) ? undefined : Math.floor((time + DAY_MS / 2) / DAY_MS);
}

/** `YYYY-MM-DD` (and anything starting with it) to a day, no time zone involved; else undefined. */
export function parseDay(iso: string | undefined): Day | undefined {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return undefined;
  const time = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(time) ? undefined : Math.round(time / DAY_MS);
}

export const dayToIso = (day: Day): string => new Date(day * DAY_MS).toISOString().slice(0, 10);

/** What the planner writes for a day: its UTC midnight, the form iteration dates have. */
export const dayStamp = (day: Day): string => `${dayToIso(day)}T00:00:00Z`;

/** The user's local calendar day ("today" is local). */
export const dayOfDate = (now: Date): Day =>
  Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS);

export const addDays = (day: Day, count: number): Day => day + count;

/** Calendar days of an inclusive range (0 when it ends before it starts). */
export const daysInRange = (start: Day, end: Day): number => Math.max(0, end - start + 1);

/** 0 Sunday … 6 Saturday. */
export const weekdayOf = (day: Day): number => (((day + 4) % 7) + 7) % 7;

export const isWeekday = (day: Day): boolean => {
  const w = weekdayOf(day);
  return w !== 0 && w !== 6;
};

/** Working days of an inclusive range ("8 wd"): the team's working-day names (default Monday to Friday) minus days off. */
export function workingDaysBetween(
  start: Day,
  end: Day,
  workingDays: readonly string[] = DEFAULT_WORKING_DAYS,
  daysOff: readonly DateRange[] = [],
): number {
  return end < start ? 0 : workingDaysLeft(dayToIso(start), dayToIso(end), workingDays, daysOff);
}
