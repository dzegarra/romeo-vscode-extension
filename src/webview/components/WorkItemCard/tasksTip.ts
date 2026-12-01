import type { WorkItemCardModel } from "../../../core/cards/models.ts";

export type TaskCounts = NonNullable<WorkItemCardModel["tasks"]>;

const total = (t: TaskCounts): number => t.todo + t.doing + t.done;

/** "1 of 4 tasks done · 1 to do, 2 in progress" (the tooltip of the bar). */
export const tasksTip = (t: TaskCounts): string =>
  `${t.done} of ${total(t)} tasks done · ${t.todo} to do, ${t.doing} in progress`;

/** The summary after the bar: "2 of 3 tasks done · 1 in progress" (the second part only while one is). */
export function tasksSummary(t: TaskCounts): string {
  const done = `${t.done} of ${total(t)} tasks done`;
  return t.doing > 0 ? `${done} · ${t.doing} in progress` : done;
}

export const taskTotal = total;
