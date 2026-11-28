import { axisPosition } from "./axis";
import type { AxisDay, Span } from "./types";

// zZ (014 FR-009; TIMELINE-8, TIMELINE-51): an InProgress item none of whose fields or tasks
// changed for N working days is "asleep". Off at 0. Working days are the axis' own days: days
// off and the gap days between iterations are not counted. Categories only, no process names.

/** The latest moment (ms) among the given `System.ChangedDate` values; undefined when none is valid. */
export function lastChangeOf(
  dates: readonly (string | undefined)[],
): number | undefined {
  const times = dates
    .map((d) => Date.parse(d ?? ""))
    .filter((t) => !Number.isNaN(t));
  return times.length ? Math.max(...times) : undefined;
}

const isWorking = (d: AxisDay): boolean => !d.dayOff && !d.gap;

/**
 * Working days of the axis between the day of the last change (not counted) and now (counted):
 * Monday's update seen on Tuesday is 1 idle day. Days of the axis only: a change before the first
 * axis day counts from the axis start.
 */
export function idleWorkingDays(
  lastChangeMs: number,
  nowMs: number,
  days: readonly AxisDay[],
): number {
  let n = 0;
  for (const d of days) {
    if (d.startMs <= nowMs && d.endMs <= lastChangeMs) continue;
    if (d.startMs > nowMs) break;
    // The day of the change itself is not idle.
    if (lastChangeMs >= d.startMs && lastChangeMs < d.endMs) continue;
    if (isWorking(d)) n += 1;
  }
  return n;
}

export interface AsleepInput {
  /** `asleepAfterDays`; 0 (or less) is off. */
  afterDays: number;
  /** Only an item in an InProgress category sleeps. */
  inProgress: boolean;
  /** `System.ChangedDate` of the item and of its tasks. */
  changedDates: readonly (string | undefined)[];
  now: Date;
  days: readonly AxisDay[];
}

export interface AsleepResult {
  /** Working days idle. */
  days: number;
  /** Position on the axis from which the item has not moved. */
  since: number;
}

/** The idle time of an asleep item, or undefined when it is awake, not InProgress or the setting is off. */
export function asleepOf(input: AsleepInput): AsleepResult | undefined {
  if (!(input.afterDays > 0) || !input.inProgress) return undefined;
  const last = lastChangeOf(input.changedDates);
  if (last === undefined) return undefined;
  const days = idleWorkingDays(last, input.now.getTime(), input.days);
  return days >= input.afterDays
    ? { days, since: axisPosition(last, input.days) }
    : undefined;
}

/** The state spans that reach into the idle time get `asleep`; the others are left as they are. */
export function markAsleep(
  spans: readonly Span[],
  since: number,
  days?: number,
): Span[] {
  return spans.map((s) =>
    s.kind === "state" && s.to > since
      ? {
          ...s,
          asleep: true,
          ...(days === undefined ? null : { asleepDays: days }),
        }
      : s,
  );
}
