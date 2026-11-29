import type { CSSProperties } from "react";
import type { AxisDay } from "../../../core/timeline/types.ts";

// The grid the Sprint timeline shares between its axis, its rows and its overlay: a CSS variable
// `--day-width` (px, set once on a common ancestor) and positions in days of the axis
// (`Axis` in core/timeline/types.ts: 1.5 is the middle of the second day).

/** Width of a day at 100 % zoom, in px. */
export const DEFAULT_DAY_WIDTH = 56;

/** Variables the axis, the overlay and every row read; put them on one ancestor of all three. */
export const gridVars = (dayWidth: number, days: number): CSSProperties =>
  ({
    "--day-width": `${String(dayWidth)}px`,
    "--days": days,
  }) as CSSProperties;

/** Runs of neighbouring days that satisfy `pick`, as `[from, to)`. */
export function runs(days: readonly AxisDay[], pick: (d: AxisDay) => boolean): [number, number][] {
  const out: [number, number][] = [];
  days.forEach((d, i) => {
    if (!pick(d)) return;
    const last = out.at(-1);
    if (last && last[1] === i) last[1] = i + 1;
    else out.push([i, i + 1]);
  });
  return out;
}

/**
 * The runs of days off of the axis (weekends, whole-team days off) as `[from, to)`: the band. A run
 * goes on through sprint, gap and margin days alike.
 */
export const dayOffRuns = (days: readonly AxisDay[]): [number, number][] =>
  runs(days, (d) => d.dayOff === true);

/** `left` of something at `at` days. */
export const dayX = (at: number): string => `calc(var(--day-width) * ${String(at)})`;

/** `left` and `width` of something from day `from` to day `to`. */
export const daySpan = (from: number, to: number): CSSProperties => ({
  left: dayX(from),
  width: `calc(var(--day-width) * ${String(Math.max(0, to - from))})`,
});

/** Total width of the days area. */
export const daysWidth = "calc(var(--day-width) * var(--days))";
