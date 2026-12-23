import { hiddenNonWorking } from "../board/timeScale";
import { timelineRange } from "../board/range";
import type { Axis, AxisDay } from "./types";

// The days axis of the Sprint timeline (014 FR-003; TIMELINE-2, TIMELINE-31). Calendar dates
// only (YYYY-MM-DD), walked in UTC so daylight saving never adds or loses a day.

const DAY_MS = 86_400_000;
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** "Tu 24": the short day of a moment, in local time. */
export function shortDay(ms: number): string {
  const d = new Date(ms);
  return `${WEEKDAYS[d.getDay()] ?? ""} ${String(d.getDate())}`;
}

export interface AxisIteration {
  id: string;
  name: string;
  /** `YYYY-MM-DD…`, the time part is ignored. */
  start: string;
  finish: string;
}

export interface AxisInput {
  iterations: readonly AxisIteration[];
  /** Weekday numbers, 0 = Sunday. The union of the teams' working days (API-TEAM-4). */
  workingDays: readonly number[];
  now: Date;
  /** Weekends and days off become shaded columns. */
  showWeekends?: boolean;
  /**
   * Days off of the whole team (`YYYY-MM-DD`, 015 US4): handled like a weekend (not drawn unless
   * the weekends are shown, a gap day between iterations, bars move over them).
   */
  daysOff?: readonly string[];
}

const parse = (date: string): number | undefined => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : undefined;
};

const iso = (utc: number): string => new Date(utc).toISOString().slice(0, 10);

const localIso = (d: Date): string =>
  `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** The union of the working days of several teams, as weekday numbers (API-TEAM-4). */
export function unionWorkingDays(teams: readonly (readonly string[])[]): number[] {
  const set = new Set<number>();
  for (const team of teams) {
    for (const name of team) {
      const n = DAY_NAMES.indexOf(name.toLowerCase());
      if (n >= 0) set.add(n);
    }
  }
  return [...set].sort((a, b) => a - b);
}

/** Whether `now` is within an iteration (its dates, both days included). */
export function isCurrent(it: Pick<AxisIteration, "start" | "finish">, now: Date): boolean {
  const s = parse(it.start);
  const f = parse(it.finish);
  const t = parse(localIso(now));
  return s !== undefined && f !== undefined && t !== undefined && s <= t && t <= f;
}

/**
 * The axis of the chosen iterations: one column per working day over `timelineRange` (the first start
 * and the last finish, 2 working days beyond each; gap days between iterations included). Weekends and
 * days off are skipped unless shown. Undefined without dated iterations.
 */
export function buildAxis(input: AxisInput): Axis | undefined {
  const dated = input.iterations.flatMap((it) => {
    const s = parse(it.start);
    const f = parse(it.finish);
    return s !== undefined && f !== undefined && s <= f ? [{ it, s, f }] : [];
  });
  if (!dated.length) return undefined;
  const working = input.workingDays.length ? input.workingDays : [0, 1, 2, 3, 4, 5, 6];
  const offDays = (input.daysOff ?? []).flatMap((d) => {
    const t = parse(d);
    return t === undefined ? [] : [t / DAY_MS];
  });
  const hidden = hiddenNonWorking(working, offDays);
  const isWorking = (utc: number): boolean => !hidden(utc / DAY_MS);
  const first = Math.min(...dated.map((d) => d.s));
  const last = Math.max(...dated.map((d) => d.f));
  const range = timelineRange(
    dated.map((d) => ({ start: d.s / DAY_MS, end: d.f / DAY_MS })),
    (day) => isWorking(day * DAY_MS),
  );
  const begin = (range?.from ?? first / DAY_MS) * DAY_MS;
  const finish = (range?.to ?? last / DAY_MS) * DAY_MS;

  const today = localIso(input.now);
  const days: AxisDay[] = [];
  let previousWeekday = -1;
  for (let t = begin; t <= finish; t += DAY_MS) {
    const d = new Date(t);
    const weekday = d.getUTCDay();
    const dayOff = !isWorking(t);
    if (dayOff && !input.showWeekends) continue;
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth();
    const dd = d.getUTCDate();
    days.push({
      date: iso(t),
      label: `${WEEKDAYS[weekday] ?? ""} ${String(dd)}`,
      weekStart: !dayOff && days.length > 0 && weekday <= previousWeekday,
      ...(dayOff ? { dayOff } : {}),
      today: iso(t) === today,
      before: t < first,
      after: t > last,
      gap: t >= first && t <= last && !dated.some((x) => x.s <= t && t <= x.f),
      startMs: new Date(y, m, dd).getTime(),
      endMs: new Date(y, m, dd + 1).getTime(),
    });
    if (!dayOff) previousWeekday = weekday;
  }

  const nowPos = axisPosition(input.now.getTime(), days);
  const nowInside =
    days.length > 0 && input.now.getTime() >= (days[0]?.startMs ?? 0) && nowPos < days.length;
  return {
    days,
    before: days.filter((d) => d.before).length,
    after: days.filter((d) => d.after).length,
    ...(nowInside ? { now: nowPos } : {}),
    nowMs: input.now.getTime(),
    weekends: input.showWeekends === true,
  };
}

/**
 * Where a moment falls on the axis, in days from its start (1.5: the middle of the second day).
 * A moment on a day off is the start of the next drawn day; before the first day 0, after the
 * last one the number of days.
 */
export function axisPosition(
  ms: number,
  days: readonly Pick<AxisDay, "startMs" | "endMs">[],
): number {
  for (const [index, day] of days.entries()) {
    if (ms < day.startMs) return index;
    if (ms < day.endMs) return index + (ms - day.startMs) / (day.endMs - day.startMs);
  }
  return days.length;
}
