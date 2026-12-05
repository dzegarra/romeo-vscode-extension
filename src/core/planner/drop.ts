// The drop target of a drag (FR-012): the sprint of the lane's team under the pointer's day, its
// highlight, the label and why a drop is refused. The host checks again before it writes. Pure.
import type { DateRange } from "../sprints/workingDays";
import { samePath } from "../sprints/paths";
import { cadenceSlots } from "./slots";
import { workingDaysBetween, type Day } from "./dates";
import type { TeamSprint } from "./release";
import type { DropTarget, PlanItem } from "../../webview/plannerProtocol";

export interface DropInput {
  /** The lane under the pointer (the team's name). */
  lane: string;
  /** The sprints of the lane's team, any order. */
  sprints: readonly TeamSprint[];
  /** The day under the pointer. */
  day: Day;
  item: Pick<PlanItem, "lane" | "iterationPath">;
  /** The item was loaded only for a parent or a link end. */
  outside?: boolean;
  /** The lane's team settings; Monday to Friday and no days off when missing. */
  workingDays?: readonly string[];
  daysOff?: readonly DateRange[];
}

export interface DropResult extends DropTarget {
  /** The sprint's days `[from, to)` to highlight; none when there is no sprint. */
  highlight?: { from: Day; to: Day };
  /** "Drop: <sprint> · N wd"; none when there is no sprint. */
  label?: string;
}

/**
 * The sprint whose slot holds the day, and that slot `[from, to)`: the slots of the axis and the lane backdrop
 * (`cadenceSlots`), so a sprint runs to the day before the next one starts, over its weekend to Monday, and a real
 * gap belongs to no sprint. The first by start when they overlap.
 */
export function slotAtDay(
  sprints: readonly TeamSprint[],
  day: Day,
): { sprint: TeamSprint; from: Day; to: Day } | undefined {
  const sorted = sprints.filter((s) => s.end >= s.start).sort((a, b) => a.start - b.start);
  const { slots } = cadenceSlots(sorted.map((s) => ({ ...s, label: s.name, members: [] })));
  const index = slots.findIndex((slot) => day >= slot.from && day < slot.to);
  const slot = slots[index];
  const sprint = sorted[index];
  return slot && sprint ? { sprint, from: slot.from, to: slot.to } : undefined;
}

export const sprintAtDay = (sprints: readonly TeamSprint[], day: Day): TeamSprint | undefined =>
  slotAtDay(sprints, day)?.sprint;

export function dropTarget(input: DropInput): DropResult {
  const { lane, item } = input;
  const mine = input.sprints.filter((s) => s.team === lane);
  const hit = slotAtDay(mine, input.day);
  const sprint = hit?.sprint;
  const base: DropResult = { lane };
  if (hit && sprint) {
    const wd = workingDaysBetween(sprint.start, sprint.end, input.workingDays, input.daysOff);
    base.sprint = sprint;
    base.highlight = { from: hit.from, to: hit.to };
    base.label = `Drop: ${sprint.name} · ${wd} wd`;
  }
  const refused = (reason: string): DropResult => ({ ...base, refused: reason });
  if (input.outside) return refused("Only the items of the plan can be moved.");
  if (item.lane !== lane) return refused("A card cannot change lane: it would change its area.");
  if (!sprint) return refused("There is no sprint there.");
  if (sprint.projected) return refused(`${sprint.name} is not created yet.`);
  if (item.iterationPath.trim() && samePath(sprint.path, item.iterationPath.trim())) {
    return refused(`It is already in ${sprint.name}.`);
  }
  return base;
}
