// The short dates the boards write ("Dec 2", "Nov 16 – 27"). English names. Pure.
import type { Day } from "../planner/dates";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_MS = 86_400_000;
const parts = (day: Day) => {
  const d = new Date(day * DAY_MS);
  return { m: d.getUTCMonth(), d: d.getUTCDate(), y: d.getUTCFullYear() };
};

/** "Dec 2". */
export const monthDay = (day: Day): string =>
  `${MONTHS[parts(day).m] ?? ""} ${String(parts(day).d)}`;

/** "Nov 16 – 27", or "Nov 30 – Dec 11" over two months. */
export function rangeText(start: Day, end: Day): string {
  const a = parts(start);
  const b = parts(end);
  return a.m === b.m && a.y === b.y
    ? `${monthDay(start)} – ${String(b.d)}`
    : `${monthDay(start)} – ${monthDay(end)}`;
}
