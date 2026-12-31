// How the list writes its dates (061 board). Pure.
import { monthDay, rangeText } from "../../../core/board/dateText.ts";
import { isWeekday, parseDay, type Day } from "../../../core/planner/dates.ts";

const dayOf = (iso: string): Day => parseDay(iso) as Day;

/** "Dec 18", "Dec 17 – 18". */
export const spanText = (start: Day, end: Day): string =>
  start === end ? monthDay(start) : rangeText(start, end);

export const isoSpanText = (start: string, end: string): string =>
  spanText(dayOf(start), dayOf(end));

/** Whether no working day lies between two days: the next one, or over a weekend. */
const follows = (a: Day, b: Day): boolean => {
  for (let d = a + 1; d < b; d++) if (isWeekday(d)) return false;
  return true;
};

/**
 * Sorted days as ranges, "Jan 22, Jan 25"; `overWeekends` joins what only a weekend splits ("Jan 22 – 25").
 */
export function daysText(days: readonly Day[], overWeekends = false): string {
  const runs: [Day, Day][] = [];
  for (const d of [...days].sort((a, b) => a - b)) {
    const run = runs.at(-1);
    if (run && (overWeekends ? follows(run[1], d) : d === run[1] + 1)) run[1] = d;
    else runs.push([d, d]);
  }
  return runs.map(([a, b]) => spanText(a, b)).join(", ");
}

export const countText = (n: number): string => `${String(n)} ${n === 1 ? "day" : "days"}`;
