// Dragging a Feature card N sprints (FR-005, FR-006): the unstarted requirements and bugs of the dragged lane's
// team shift by N of that team's sprints (by index: projected ones count only to refuse), and their Proposed
// Tasks follow. Started and finished work, and work with no sprint, stays and is listed with the reason.
// Refused as a whole for a projected sprint, a place past the team's sprints, or when nothing would move.
// States are told apart by category from the process metadata, never by name (constitution I). Pure.
import type { ProcessModel } from "../process/model";
import { samePath } from "../sprints/paths";
import { classify } from "../process/stateCategory";
import { teamSprintsInOrder } from "./cadences";
import type { Day } from "./dates";
import type { PlannerItem } from "./items";
import type { TeamSprint } from "./release";

/** A requirement or bug of the Feature, or a Task of one of them (`parentId` is the requirement's id). */
export type ShiftItem = Pick<
  PlannerItem,
  "id" | "type" | "state" | "iterationPath" | "team" | "parentId" | "level" | "outside"
>;

export interface ShiftTask {
  id: number;
  type: string;
  state: string;
  /** The requirement or bug it belongs to. */
  parentId: number;
}

export interface Shift {
  featureId: number;
  lane: string;
  by: number;
  /** Each moving item, then its Tasks (`task` is true for them). */
  moves: { id: number; to: TeamSprint; task?: true }[];
  staying: { id: number; why: string }[];
}

export interface FeatureShift extends Shift {
  /** Why the whole shift is refused; moves are then empty. */
  refused?: string;
}

export interface FeatureShiftInput {
  process: ProcessModel;
  featureId: number;
  /** The dragged lane's team. */
  lane: string;
  /** Sprints to move: positive later, negative earlier. */
  by: number;
  /** Every planner sprint; only the lane team's count. */
  sprints: readonly TeamSprint[];
  /** The planner items (any level, any lane); the Feature's own requirements and bugs of the lane are used. */
  items: readonly ShiftItem[];
  /** The Tasks of those requirements and bugs, read fresh. */
  tasks: readonly ShiftTask[];
}

/**
 * N for a drag of a Feature: the index of the lane team's sprint at the pointer day minus that at the grab day. A day
 * between sprints counts as the nearest earlier sprint; none before the first sprint (undefined, no target).
 */
export function shiftBy(
  sprints: readonly TeamSprint[],
  lane: string,
  grabDay: Day,
  day: Day,
): number | undefined {
  const ordered = teamSprintsInOrder(sprints.filter((s) => s.team === lane));
  const indexAt = (d: Day): number => ordered.filter((s) => s.start <= d).length - 1;
  const from = indexAt(grabDay);
  const to = indexAt(day);
  return from < 0 || to < 0 ? undefined : to - from;
}

export function shiftFeature(input: FeatureShiftInput): FeatureShift {
  const { process, featureId, lane, by } = input;
  const shift: FeatureShift = { featureId, lane, by, moves: [], staying: [] };
  const refuse = (refused: string): FeatureShift => ({ ...shift, moves: [], refused });
  if (!Number.isInteger(by) || by === 0) return refuse("Drop the card on another sprint.");

  const ordered = teamSprintsInOrder(input.sprints.filter((s) => s.team === lane));
  const mine = input.items.filter(
    (i) =>
      !i.outside &&
      i.parentId === featureId &&
      i.team === lane &&
      (i.level === "requirement" || i.level === "bug"),
  );
  for (const item of mine) {
    const category = classify(process, item.type, item.state);
    const at = ordered.findIndex((s) => samePath(s.path, item.iterationPath));
    if (category !== "Proposed") {
      shift.staying.push({ id: item.id, why: item.state });
      continue;
    }
    if (at < 0) {
      shift.staying.push({ id: item.id, why: "no sprint" });
      continue;
    }
    const to = ordered[at + by];
    if (at + by < 0) {
      return refuse(`#${String(item.id)} would land before the first sprint of ${lane}.`);
    }
    if (!to) {
      return refuse(`#${String(item.id)} would land past the last sprint of ${lane}.`);
    }
    if (to.projected) {
      return refuse(`#${String(item.id)} would land in ${to.name}, which is not created yet.`);
    }
    shift.moves.push({ id: item.id, to });
    for (const task of input.tasks) {
      if (task.parentId !== item.id) continue;
      if (classify(process, task.type, task.state) === "Proposed") {
        shift.moves.push({ id: task.id, to, task: true });
      } else {
        shift.staying.push({ id: task.id, why: task.state });
      }
    }
  }
  if (!shift.moves.length) {
    return refuse("This card has no unstarted item with a sprint in this lane: nothing to shift.");
  }
  return shift;
}
