// Working days left in a sprint (003/FR-006): calendar dates only, counted in UTC days so
// daylight saving changes never add or lose a day; today and the last day both count.

const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const DAY_MS = 86_400_000;

const toUtc = (date: string): number =>
  Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));

export interface DateRange {
  /** `YYYY-MM-DD…` (the time part is ignored). */
  start: string;
  end: string;
}

/** The user's local date as `YYYY-MM-DD` ("today" is local, 003 Edge Cases). */
export function localDate(now: Date): string {
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${m}-${d}`;
}

export function workingDaysLeft(
  today: string,
  finish: string,
  workingDays: readonly string[],
  daysOff: readonly DateRange[] = [],
): number {
  const working = new Set(workingDays.map((d) => d.toLowerCase()));
  const off = daysOff.map((r) => [toUtc(r.start), toUtc(r.end)] as const);
  let n = 0;
  for (let t = toUtc(today), end = toUtc(finish); t <= end; t += DAY_MS) {
    const name = DAY_NAMES[new Date(t).getUTCDay()] ?? "";
    if (working.has(name) && !off.some(([a, b]) => t >= a && t <= b)) n++;
  }
  return n;
}
