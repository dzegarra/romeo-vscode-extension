// Where the Capacity planner's scroller opens (051/FR-007, FR-008): today centred in the part the labels leave visible.
import type { Day } from "./dates.ts";

export interface TodayLeftInput {
  today: Day;
  /** The first day of the axis. */
  from: Day;
  /** The last day of the axis; today after it: no scroll. */
  to?: Day;
  pxPerWeek: number;
  /** The sticky labels' width at the left. */
  labelW: number;
  /** The scroller's visible width. */
  viewW: number;
}

/** The scrollLeft that centres today right of the labels; `undefined`: today is not on the axis, no scroll. */
export function todayLeft(input: TodayLeftInput): number | undefined {
  const { today, from, to, pxPerWeek, labelW, viewW } = input;
  if (today < from || (to !== undefined && today > to)) return undefined;
  const x = ((today + 0.5 - from) * pxPerWeek) / 7;
  return Math.max(0, Math.round(x - (viewW - labelW) / 2));
}
