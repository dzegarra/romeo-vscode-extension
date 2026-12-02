import { workingDaysLeft } from "../sprints/workingDays";

// How long a review has waited (009 FR-003, research R2): the working days of the user's team
// after the publication day, up to today included. 0 on the day of publication.

const DAY_MS = 86_400_000;
const nextDay = (date: string) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);

export function workingDaysWaited(
  publishedAt: string,
  today: string,
  workingDays: readonly string[],
): number {
  const from = nextDay(publishedAt.slice(0, 10));
  return from > today ? 0 : workingDaysLeft(from, today, workingDays);
}

// Working time in hours, ported from the old project's rules (PRIM-2). Local time zone; a day with a
// daylight saving change counts 23 or 25 hours.

const DEFAULT_WEEK = [1, 2, 3, 4, 5];
const WEEKDAY_NUMBERS: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

/** The team's working days as `Date.getDay()` numbers; none known (empty or unrecognised): Mon–Fri (009). */
function weekdayNumbers(workingDays: readonly string[]): ReadonlySet<number> {
  const days = workingDays
    .map((d) => WEEKDAY_NUMBERS[d.toLowerCase()])
    .filter((n): n is number => n !== undefined);
  return new Set(days.length > 0 ? days : DEFAULT_WEEK);
}

const nextLocalMidnight = (ms: number): number => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
};

/** Milliseconds of [start, end) that fall on working days of the local time zone; 0 when end is not after start. */
export function workingMsBetween(
  start: number,
  end: number,
  workingDays: readonly string[],
): number {
  const days = weekdayNumbers(workingDays);
  let total = 0;
  let cursor = start;
  while (cursor < end) {
    const next = nextLocalMidnight(cursor);
    if (days.has(new Date(cursor).getDay())) total += Math.min(next, end) - cursor;
    cursor = next;
  }
  return total;
}

/** The moment (epoch ms) when `ms` of working time have passed since `start`; a non-working start counts from the next working day, 00:00. */
export function addWorkingMs(start: number, ms: number, workingDays: readonly string[]): number {
  const days = weekdayNumbers(workingDays);
  let remaining = Math.max(0, ms);
  let cursor = start;
  for (;;) {
    const next = nextLocalMidnight(cursor);
    if (days.has(new Date(cursor).getDay())) {
      const available = next - cursor;
      if (remaining <= available) return cursor + remaining;
      remaining -= available;
    }
    cursor = next;
  }
}
