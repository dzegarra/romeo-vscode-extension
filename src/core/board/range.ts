// The range of days a board draws around its sprints (058): always 2 working days before the first
// start and 2 after the last end. Pure.
import type { Day } from "../planner/dates";

export const EDGE_WORKING_DAYS = 2;

/** Safety stop when no day is a working day. */
const MAX_WALK = 366;

/** The day `count` working days away from `day` (`step` -1 before, 1 after). */
function walk(day: Day, step: 1 | -1, count: number, isWorkingDay: (d: Day) => boolean): Day {
  let left = count;
  let d = day;
  for (let i = 0; i < MAX_WALK && left > 0; i++) {
    d += step;
    if (isWorkingDay(d)) left--;
  }
  return d;
}

/** Inclusive `{ from, to }` of the sprints plus the edge working days; undefined without sprints. */
export function timelineRange(
  sprints: readonly { start: Day; end: Day }[],
  isWorkingDay: (d: Day) => boolean,
): { from: Day; to: Day } | undefined {
  if (sprints.length === 0) return undefined;
  const first = Math.min(...sprints.map((s) => s.start));
  const last = Math.max(...sprints.map((s) => s.end));
  return {
    from: walk(first, -1, EDGE_WORKING_DAYS, isWorkingDay),
    to: walk(last, 1, EDGE_WORKING_DAYS, isWorkingDay),
  };
}
