import type { CSSProperties } from "react";

// The grid the Sprint timeline shares between its axis, its rows and its overlay: a CSS variable
// `--day-width` (px, set once on a common ancestor) and positions in days of the axis
// (`Axis` in core/timeline/types.ts: 1.5 is the middle of the second day).

/** Width of a day at 100 % zoom, in px. */
export const DEFAULT_DAY_WIDTH = 56;

/** Variables the axis, the overlay and every row read; put them on one ancestor of all three. */
export const gridVars = (dayWidth: number, days: number): CSSProperties =>
  ({ "--day-width": `${String(dayWidth)}px`, "--days": days }) as CSSProperties;

/** `left` of something at `at` days. */
export const dayX = (at: number): string => `calc(var(--day-width) * ${String(at)})`;

/** `left` and `width` of something from day `from` to day `to`. */
export const daySpan = (from: number, to: number): CSSProperties => ({
  left: dayX(from),
  width: `calc(var(--day-width) * ${String(Math.max(0, to - from))})`,
});

/** Total width of the days area. */
export const daysWidth = "calc(var(--day-width) * var(--days))";
