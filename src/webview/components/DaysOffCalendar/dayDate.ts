import type { Day } from "../../../core/planner/dates.ts";

const DAY_MS = 86_400_000;

/** A planner day as the local date of the same calendar day (no time-zone drift: built from its parts). */
export function dayToDate(day: Day): Date {
  const u = new Date(day * DAY_MS);
  return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), 12);
}

/** The planner day of a local date's calendar day, whatever its time of day. */
export function dateToDay(date: Date): Day {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;
}
