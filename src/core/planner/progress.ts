// Progress of the release planner: the effort of the requirements already done over the effort of all
// of them (FR-007). Bugs are not counted. An unestimated requirement counts as 0 and is counted apart. Pure.
import type { PlannerItem } from "./items";

export interface Progress {
  /** Effort of the requirements done. */
  done: number;
  /** Effort of all the requirements (none Removed: they are not in the model). */
  total: number;
  /** Open requirements with no estimate. */
  unestimated: number;
}

export const NO_PROGRESS: Progress = { done: 0, total: 0, unestimated: 0 };

type ProgressItem = Pick<PlannerItem, "level" | "tone" | "open" | "effort">;

export const round1 = (value: number): number => Math.round(value * 10) / 10;

export function progressOf(items: readonly ProgressItem[]): Progress {
  let done = 0;
  let total = 0;
  let unestimated = 0;
  for (const item of items) {
    if (item.level !== "requirement") continue;
    const effort = item.effort ?? 0;
    total += effort;
    if (item.tone === "done") done += effort;
    if (item.open && item.effort === undefined) unestimated += 1;
  }
  return { done: round1(done), total: round1(total), unestimated };
}

export const addProgress = (a: Progress, b: Progress): Progress => ({
  done: round1(a.done + b.done),
  total: round1(a.total + b.total),
  unestimated: a.unestimated + b.unestimated,
});

/** 0 to 100, whole percent; nothing to do is 0. */
export const percentDone = (progress: Progress): number =>
  progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

/** Effort of the open requirements ("left"). */
export const effortLeft = (items: readonly ProgressItem[]): number =>
  round1(
    items.reduce(
      (sum, item) => (item.level === "requirement" && item.open ? sum + (item.effort ?? 0) : sum),
      0,
    ),
  );
