// Dragging a Feature card N sprints (FR-005, FR-006): the unstarted requirements and bugs of the dragged lane's
// team shift by N of that team's sprints (by index, projected ones included), and their Proposed
// Tasks follow. Started and finished work, and work with no sprint, stays and is listed with the reason.
// A landing in projected sprints asks for them (`needs`, 040/FR-015). Refused as a whole for a place past the
// team's sprints, or when nothing would move.
// States are told apart by category from the process metadata, never by name (constitution I). Pure.
import type { ProcessModel } from "../process/model";
import { samePath } from "../sprints/paths";
import { classify } from "../process/stateCategory";
import { teamSprintsInOrder } from "./cadences";
import type { Day } from "./dates";
import type { PlannerItem } from "./items";
import { needsOf, type SprintNeeds } from "./needs";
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
  /** Projected sprints that moves land in: to create before anything is written (their `to` has no path). */
  needs?: SprintNeeds;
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

/** Whether an item is one a drag of the Feature's card moves, before its lane is looked at. */
export const movesWithFeature = (
  item: { parentId?: number; level: string; outside?: boolean },
  featureId: number,
): boolean =>
  !item.outside &&
  item.parentId === featureId &&
  (item.level === "requirement" || item.level === "bug");

/** What a shift does with one requirement or bug: it moves, it stays, or it refuses the whole shift. */
export type Landing = { to: TeamSprint } | { stays: "started" | "no sprint" } | { refused: string };

/**
 * Where an item of the lane lands, `by` sprints on from index `at` of the lane's sprints in order (negative: it has
 * none). The page tells with it which sprints a drag would create (040/FR-015).
 */
export function landingOf(
  ordered: readonly TeamSprint[],
  item: { id: number; proposed: boolean; at: number },
  by: number,
  lane: string,
): Landing {
  const { id, proposed, at } = item;
  if (!proposed) return { stays: "started" };
  if (at < 0) return { stays: "no sprint" };
  if (at + by < 0) {
    return { refused: `#${String(id)} would land before the first sprint of ${lane}.` };
  }
  const to = ordered[at + by];
  if (!to) return { refused: `#${String(id)} would land past the last sprint of ${lane}.` };
  if (to.projected && !to.cadence) {
    return { refused: `#${String(id)} would land in ${to.name}, which is not created yet.` };
  }
  return { to };
}

export function shiftFeature(input: FeatureShiftInput): FeatureShift {
  const { process, featureId, lane, by } = input;
  const shift: FeatureShift = { featureId, lane, by, moves: [], staying: [] };
  const refuse = (refused: string): FeatureShift => ({ ...shift, moves: [], refused });
  if (!Number.isInteger(by) || by === 0) return refuse("Drop the card on another sprint.");

  const ordered = teamSprintsInOrder(input.sprints.filter((s) => s.team === lane));
  const mine = input.items.filter((i) => movesWithFeature(i, featureId) && i.team === lane);
  for (const item of mine) {
    const proposed = classify(process, item.type, item.state) === "Proposed";
    // A projected sprint has no path: nothing is in it.
    const at = ordered.findIndex((s) => !s.projected && samePath(s.path, item.iterationPath));
    const landing = landingOf(ordered, { id: item.id, proposed, at }, by, lane);
    if ("refused" in landing) return refuse(landing.refused);
    if ("stays" in landing) {
      shift.staying.push({
        id: item.id,
        why: landing.stays === "started" ? item.state : "no sprint",
      });
      continue;
    }
    const { to } = landing;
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
  // One lane is in one cadence: "several" cannot happen.
  const needs = needsOf(shift.moves.map((m) => m.to));
  return typeof needs === "object" ? { ...shift, needs } : shift;
}
