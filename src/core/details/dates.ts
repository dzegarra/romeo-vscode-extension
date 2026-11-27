// Dates of the details panel (012/FR-021): one short text in local time and the full moment for a
// tooltip. Pure: `now` is passed in, the format is fixed (en-GB-like), never the host's locale.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export interface DateOptions {
  /**
   * A date without a time: it never shows one and is read as the calendar day the value names
   * (UTC), so it does not move to the day before in a time zone west of Greenwich.
   */
  dateOnly?: boolean;
}

interface Parts {
  y: number;
  m: number;
  d: number;
  wd: number;
  hh: number;
  mm: number;
  ss: number;
}

function partsOf(date: Date, utc: boolean): Parts {
  return utc
    ? {
        y: date.getUTCFullYear(),
        m: date.getUTCMonth(),
        d: date.getUTCDate(),
        wd: date.getUTCDay(),
        hh: date.getUTCHours(),
        mm: date.getUTCMinutes(),
        ss: date.getUTCSeconds(),
      }
    : {
        y: date.getFullYear(),
        m: date.getMonth(),
        d: date.getDate(),
        wd: date.getDay(),
        hh: date.getHours(),
        mm: date.getMinutes(),
        ss: date.getSeconds(),
      };
}

const two = (n: number): string => String(n).padStart(2, "0");
const clock = (p: Parts): string => `${two(p.hh)}:${two(p.mm)}`;

/** Whole calendar days from `a` to `b` (local days, so a DST change does not shift it). */
const dayNumber = (p: Parts): number => Date.UTC(p.y, p.m, p.d) / 86_400_000;

function plain(p: Parts, now: Parts): string {
  const day = `${p.d} ${MONTHS[p.m]}`;
  return p.y === now.y ? day : `${day} ${p.y}`;
}

/** `shortDate("2026-11-26T14:20:00Z", now)`: "just now", "12 min ago", "3 h ago", "yesterday, 14:20", "Mon, 14:20", "16 Nov", "18 Dec 2025". An unreadable value is returned as it is. */
export function shortDate(iso: string, now: number, options: DateOptions = {}): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const nowDate = new Date(now);
  if (options.dateOnly) return plain(partsOf(date, true), partsOf(nowDate, false));
  const p = partsOf(date, false);
  const n = partsOf(nowDate, false);
  const diff = now - date.getTime();
  if (diff < 0) return plain(p, n); // a date in the future: the plain date
  if (diff < MINUTE) return "just now";
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} min ago`;
  const days = dayNumber(n) - dayNumber(p);
  if (days === 0) return `${Math.floor(diff / HOUR)} h ago`;
  if (days === 1) return `yesterday, ${clock(p)}`;
  if (days < 7) return `${DAYS[p.wd]}, ${clock(p)}`;
  return plain(p, n);
}

/** `fullDate("2026-11-26T14:20:07Z")`: "Thursday 26 November 2026, 14:20:07" in local time; a date-only value has no time. */
export function fullDate(iso: string, options: DateOptions = {}): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const p = partsOf(date, options.dateOnly === true);
  const day = `${DAYS_LONG[p.wd]} ${p.d} ${MONTHS_LONG[p.m]} ${p.y}`;
  return options.dateOnly ? day : `${day}, ${clock(p)}:${two(p.ss)}`;
}
