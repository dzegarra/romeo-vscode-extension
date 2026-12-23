// The time scale the boards share (058): one px-per-day zoom, the precision it gives, the visible days,
// the date-row labels and the grid lines, all from one place. Days are UTC day numbers (planner/dates.ts);
// "now" is local. Pure.
import { dayOfDate, weekdayOf, type Day } from "../planner/dates";
import { WHEEL_NOTCH, ZOOM_FACTOR } from "../timeline/zoom";

export type Precision = "day" | "week" | "month";

/** From this many px a day, labels and lines are per day. */
export const DAY_PRECISION_PX = 40;
/** From this many px a day (below the day one), per week; below, per month. */
export const WEEK_PRECISION_PX = 8;

export const precisionOf = (pxPerDay: number): Precision =>
  pxPerDay >= DAY_PRECISION_PX ? "day" : pxPerDay >= WEEK_PRECISION_PX ? "week" : "month";

/** Zoom limits in px per day. */
export interface ZoomLimits {
  min: number;
  max: number;
  default: number;
}

/** Each board's limits; the planners' were 30..240 px a week. */
export const BOARD_ZOOM = {
  releasePlanner: { min: 30 / 7, max: 240 / 7, default: 80 / 7 },
  capacityPlanner: { min: 30 / 7, max: 240 / 7, default: 90 / 7 },
  sprintTimeline: { min: 32, max: 640, default: 64 },
} as const satisfies Record<string, ZoomLimits>;

/** Within the limits; anything that is not a number is the default. */
export function clampZoom(px: unknown, limits: ZoomLimits): number {
  return typeof px === "number" && Number.isFinite(px)
    ? Math.min(limits.max, Math.max(limits.min, px))
    : limits.default;
}

export const zoomIn = (px: number, limits: ZoomLimits): number =>
  clampZoom(px * ZOOM_FACTOR, limits);

export const zoomOut = (px: number, limits: ZoomLimits): number =>
  clampZoom(px / ZOOM_FACTOR, limits);

/** After a wheel delta (negative zooms in): a notch of 100 is one step, small deltas add up. */
export const wheelZoom = (px: number, limits: ZoomLimits, deltaY: number): number =>
  clampZoom(px * ZOOM_FACTOR ** (-deltaY / WHEEL_NOTCH), limits);

/** Working hours, in minutes from midnight. */
export interface WorkingHours {
  start: number;
  end: number;
}

export const DEFAULT_WORKING_HOURS: WorkingHours = { start: 9 * 60, end: 17 * 60 };

const HHMM = /^(\d{1,2}):(\d{2})$/;
const minutesOf = (text: unknown): number | undefined => {
  const m = typeof text === "string" ? HHMM.exec(text.trim()) : null;
  if (!m) return undefined;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : undefined;
};

/** The setting (`{ start: "HH:MM", end: "HH:MM" }`); anything invalid, or an end not after the start, is the default. */
export function normalizeWorkingHours(raw: unknown): WorkingHours {
  const o = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const start = minutesOf(o["start"]);
  const end = minutesOf(o["end"]);
  return start === undefined || end === undefined || end <= start
    ? DEFAULT_WORKING_HOURS
    : { start, end };
}

/** Where now is on the axis: today plus the share of the working hours elapsed (0 before them, 1 after). Local time. */
export function nowPosition(now: Date, hours: WorkingHours = DEFAULT_WORKING_HOURS): number {
  const minutes = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const share = (minutes - hours.start) / (hours.end - hours.start);
  return dayOfDate(now) + Math.min(1, Math.max(0, share));
}

/** A `hideDay` predicate: days whose weekday (0 Sunday … 6 Saturday) is not a working one, and days off. */
export const hiddenNonWorking = (
  workingWeekdays: readonly number[],
  daysOff: readonly Day[],
): ((day: Day) => boolean) => {
  const off = new Set(daysOff);
  return (day) => !workingWeekdays.includes(weekdayOf(day)) || off.has(day);
};

export interface ScaleDay {
  day: Day;
  x: number;
  w: number;
  weekday: number;
  /** The first visible day of its calendar month in the range. */
  monthStart: boolean;
  /** Monday, or the first visible day of its week when Monday is hidden (or out of the range). */
  weekStart: boolean;
}

export interface ScaleLabel {
  day: Day;
  x: number;
  text: string;
  kind: Precision;
}

export interface ScaleLine {
  x: number;
  kind: Precision;
}

export interface TimeScale {
  precision: Precision;
  pxPerDay: number;
  /** Px of the visible days. */
  width: number;
  /** Px from the left of a fractional day; a hidden day has no width, so inside it is the next visible day's start. */
  x(position: number): number;
  /** The fractional day at a px from the left (the inverse of `x`). */
  dayAt(x: number): number;
  days: ScaleDay[];
  labels: ScaleLabel[];
  lines: ScaleLine[];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const DAY_MS = 86_400_000;
const dateOf = (day: Day): Date => new Date(day * DAY_MS);
/** Weeks start on Monday (day 4 of the epoch). */
const weekIndex = (day: Day): number => Math.floor((day - 4) / 7);

export function buildTimeScale(opts: {
  from: Day;
  /** Inclusive. */
  to: Day;
  pxPerDay: number;
  hideDay?: (day: Day) => boolean;
}): TimeScale {
  const { from, to, pxPerDay, hideDay } = opts;
  const precision = precisionOf(pxPerDay);
  const days: ScaleDay[] = [];
  /** x of the start of day `from + i`; a hidden day starts where the next visible one does. */
  const startX: number[] = [];
  let width = 0;
  let prev: ScaleDay | undefined;
  for (let day = from; day <= to; day++) {
    startX.push(width);
    if (hideDay?.(day)) continue;
    const weekday = weekdayOf(day);
    const cur: ScaleDay = {
      day,
      x: width,
      w: pxPerDay,
      weekday,
      monthStart: !prev || dateOf(prev.day).getUTCMonth() !== dateOf(day).getUTCMonth(),
      weekStart: weekday === 1 || !prev || weekIndex(prev.day) !== weekIndex(day),
    };
    days.push(cur);
    prev = cur;
    width += pxPerDay;
  }
  startX.push(width);

  const hidden = (day: Day): boolean => !!hideDay?.(day);
  const x = (position: number): number => {
    if (!(position > from)) return 0;
    if (position >= to + 1) return width;
    const day = Math.floor(position);
    const base = startX[day - from] ?? width;
    return hidden(day) ? base : base + (position - day) * pxPerDay;
  };
  const dayAt = (px: number): number => {
    const first = days[0];
    const last = days.at(-1);
    if (!first || !last) return from;
    if (px <= 0) return first.day;
    if (px >= width) return last.day + 1;
    let lo = 0;
    let hi = days.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((days[mid] as ScaleDay).x <= px) lo = mid;
      else hi = mid - 1;
    }
    const hit = days[lo] as ScaleDay;
    return hit.day + (px - hit.x) / pxPerDay;
  };

  return {
    precision,
    pxPerDay,
    width,
    x,
    dayAt,
    days,
    labels: labelsOf(days, precision),
    lines: linesOf(days, precision),
  };
}

function labelsOf(days: readonly ScaleDay[], precision: Precision): ScaleLabel[] {
  const out: ScaleLabel[] = [];
  let lastMonth = -1; // the month (year * 12 + month) of the last label
  for (const d of days) {
    const date = dateOf(d.day);
    const month = date.getUTCFullYear() * 12 + date.getUTCMonth();
    const name = MONTHS[date.getUTCMonth()] ?? "";
    const num = date.getUTCDate();
    if (precision === "month") {
      if (!d.monthStart) continue;
      const year = out.length === 0 || date.getUTCMonth() === 0;
      out.push({
        day: d.day,
        x: d.x,
        text: year ? `${name} ${date.getUTCFullYear()}` : name,
        kind: "month",
      });
      continue;
    }
    if (precision === "week" && !d.weekStart) continue;
    // The first label of each month carries the month.
    const text =
      month !== lastMonth
        ? `${name} ${num}`
        : precision === "day"
          ? `${WEEKDAYS[d.weekday] ?? ""} ${num}`
          : String(num);
    lastMonth = month;
    out.push({ day: d.day, x: d.x, text, kind: precision });
  }
  return out;
}

function linesOf(days: readonly ScaleDay[], precision: Precision): ScaleLine[] {
  const out: ScaleLine[] = [];
  for (const d of days) {
    // One line per x: the stronger kind wins over the day line.
    if (precision === "day") out.push({ x: d.x, kind: d.weekStart ? "week" : "day" });
    else if (precision === "week" && d.weekStart) out.push({ x: d.x, kind: "week" });
    else if (precision === "month" && d.monthStart) out.push({ x: d.x, kind: "month" });
  }
  return out;
}
