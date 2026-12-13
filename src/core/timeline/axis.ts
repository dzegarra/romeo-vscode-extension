import { mergeSprints } from "./sprintMerge";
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

/** Working days drawn after the last iteration while one of them is current (TIMELINE-31). */
export const AFTER_DAYS = 2;
/** Working days drawn before the first iteration when a PR started earlier. */
export const BEFORE_DAYS = 1;

export interface AxisIteration {
  id: string;
  name: string;
  /** The iteration path (046), when known. */
  path?: string;
  /** Unique label when leaf names collide (046); the tooltip uses it. */
  label?: string;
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
  /** Earliest moment drawn before the first iteration (a PR that started earlier), ms. */
  earliestMs?: number;
  /** 022: sprints with the same dates draw one bracket (default off here; the view passes the setting). */
  mergeSprints?: boolean;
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
 * The axis of the chosen iterations: one column per working day from the first start to the last
 * finish (gap days between iterations included), brackets with lanes, +2 days after only while an
 * iteration is current, 1 day before for an earlier PR. Undefined without dated iterations.
 */
export function buildAxis(input: AxisInput): Axis | undefined {
  const dated = input.iterations.flatMap((it) => {
    const s = parse(it.start);
    const f = parse(it.finish);
    return s !== undefined && f !== undefined && s <= f ? [{ it, s, f }] : [];
  });
  if (!dated.length) return undefined;
  const working = input.workingDays.length ? input.workingDays : [0, 1, 2, 3, 4, 5, 6];
  const off = new Set(input.daysOff ?? []);
  const isWorking = (utc: number): boolean =>
    working.includes(new Date(utc).getUTCDay()) && !off.has(iso(utc));
  const first = Math.min(...dated.map((d) => d.s));
  const last = Math.max(...dated.map((d) => d.f));
  const current = dated.some((d) => isCurrent(d.it, input.now));

  const wantBefore = input.earliestMs !== undefined && earliestIsBefore(input.earliestMs, first);
  let begin = first;
  if (wantBefore) {
    for (let found = 0, off = 1; found < BEFORE_DAYS && off <= 14; off += 1) {
      if (isWorking(first - off * DAY_MS)) {
        found += 1;
        begin = first - off * DAY_MS;
      }
    }
  }

  const today = localIso(input.now);
  const days: AxisDay[] = [];
  let margin = 0;
  let previousWeekday = -1;
  const limit = current ? AFTER_DAYS : 0;
  for (let t = begin; t <= last || margin < limit; t += DAY_MS) {
    const d = new Date(t);
    const weekday = d.getUTCDay();
    const dayOff = !isWorking(t);
    if (dayOff && !input.showWeekends) continue;
    if (t > last && !dayOff) margin += 1;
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

  const span = (s: number, f: number): { from: number; to: number } | undefined => {
    const idx = days.flatMap((day, i) => {
      const t = parse(day.date) ?? 0;
      return t >= s && t <= f ? [i] : [];
    });
    return idx.length ? { from: idx[0] ?? 0, to: (idx.at(-1) ?? 0) + 1 } : undefined;
  };
  const groups = input.mergeSprints
    ? mergeSprints(dated.map((d) => d.it)).map((g) => ({
        id: g.id,
        label: g.label,
        names: g.names,
        members: g.members,
      }))
    : dated.map((d) => ({
        id: d.it.id,
        label: d.it.label ?? d.it.name,
        names: undefined,
        members: [d.it],
      }));
  const raw = groups
    .map((g) => {
      const m = g.members[0];
      const s = m ? parse(m.start) : undefined;
      const f = m ? parse(m.finish) : undefined;
      const range = s !== undefined && f !== undefined ? span(s, f) : undefined;
      return range
        ? {
            iterationId: g.id,
            name: g.label,
            ...range,
            current: g.members.some((x) => isCurrent(x, input.now)),
            ...(g.names ? { names: g.names } : {}),
          }
        : undefined;
    })
    .filter((b): b is NonNullable<typeof b> => b !== undefined)
    .sort((a, b) => a.from - b.from || a.to - b.to);
  const laneEnds: number[] = [];
  const brackets = raw.map((b) => {
    let lane = laneEnds.findIndex((end) => end <= b.from);
    if (lane < 0) lane = laneEnds.length;
    laneEnds[lane] = b.to;
    return { ...b, lane };
  });

  const nowPos = axisPosition(input.now.getTime(), days);
  const nowInside =
    days.length > 0 && input.now.getTime() >= (days[0]?.startMs ?? 0) && nowPos < days.length;
  return {
    days,
    brackets,
    before: days.filter((d) => d.before).length,
    after: days.filter((d) => d.after).length,
    ...(nowInside ? { now: nowPos } : {}),
    weekends: input.showWeekends === true,
  };
}

function earliestIsBefore(ms: number, firstUtc: number): boolean {
  const f = new Date(firstUtc);
  return ms < new Date(f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate()).getTime();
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
