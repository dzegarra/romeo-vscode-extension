// The drop target of a drag (FR-012): the sprint of the lane's team under the pointer's day, its
// highlight, the label and why a drop is refused. The host checks again before it writes. Pure.
import type { DateRange } from "../sprints/workingDays";
import { samePath } from "../sprints/paths";
import { cadenceSlots } from "./slots";
import { workingDaysBetween, type Day } from "./dates";
import { needsOf, notCreated, type SprintNeeds } from "./needs";
import { shiftBy } from "./featureShift";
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
  /** Not refused, but these projected sprints have to be created first (040/FR-015). */
  needs?: SprintNeeds;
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
  if (sprint.projected) {
    const needs = needsOf([sprint]);
    return typeof needs === "object" ? { ...base, needs } : refused(notCreated(sprint.name));
  }
  if (item.iterationPath.trim() && samePath(sprint.path, item.iterationPath.trim())) {
    return refused(`It is already in ${sprint.name}.`);
  }
  return base;
}

export interface FeatureDropInput {
  /** The lane under the pointer (the team's name). */
  lane: string;
  /** The planner's sprints (the lane team's count). */
  sprints: readonly TeamSprint[];
  /** The day under the pointer when the card was grabbed, and now. */
  grabDay: Day;
  day: Day;
  /** The lane the Feature card was dragged from. */
  feature: { lane: string };
  workingDays?: readonly string[];
  daysOff?: readonly DateRange[];
}

export interface FeatureDropResult extends DropResult {
  /** Sprints to shift by, when the pointer is over a sprint of the lane. */
  by?: number;
}

const plural = (n: number): string => `${String(n)} sprint${n === 1 ? "" : "s"}`;

/**
 * Where a dragged Feature card would land (FR-005): the sprint of the lane's team under the pointer, and how many
 * sprints that is from the one under the grab. Refuses what the page can know (another lane, no sprint, no shift, a
 * projected sprint that cannot be created); the host checks the items again (`shiftFeature`), and only it knows
 * every sprint the items land in: `needs` here is the sprint under the pointer. Pure.
 */
export function featureDropTarget(input: FeatureDropInput): FeatureDropResult {
  const { lane } = input;
  const mine = input.sprints.filter((s) => s.team === lane);
  const hit = slotAtDay(mine, input.day);
  const sprint = hit?.sprint;
  const base: FeatureDropResult = { lane };
  if (hit && sprint) {
    base.sprint = sprint;
    base.highlight = { from: hit.from, to: hit.to };
  }
  const refused = (reason: string): FeatureDropResult => ({ ...base, refused: reason });
  if (input.feature.lane !== lane) {
    return refused("A card cannot change lane: it would change its area.");
  }
  if (!sprint) return refused("There is no sprint there.");
  const needs = needsOf([sprint]);
  if (sprint.projected && typeof needs !== "object") return refused(notCreated(sprint.name));
  const by = shiftBy(input.sprints, lane, input.grabDay, input.day);
  if (by === undefined) return refused("There is no sprint there.");
  if (by === 0) return { ...refused("Drop the card on another sprint."), by };
  return {
    ...base,
    by,
    ...(typeof needs === "object" ? { needs } : {}),
    label: `Shift ${by > 0 ? "+" : "\u2212"}${plural(Math.abs(by))} \u00b7 ${sprint.name}`,
  };
}
