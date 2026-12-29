// A requirement or bug dropped on a Feature card (FR-007, FR-008): the Feature becomes its parent. In another
// team's lane it also takes that team's team field value (the Feature's when the target team owns it, else the
// team's default value, API-TEAM-6) and the target team's sprint that holds the start day of its current sprint;
// its open Tasks follow. A drop that cannot be done is refused with the reason. States are told apart by
// category from the process metadata, never by name (constitution I). Pure.
import type { ProcessModel } from "../process/model";
import { classify, isClosed } from "../process/stateCategory";
import { pathIsUnder, samePath } from "../sprints/paths";
import { sprintAtDay } from "./drop";
import type { OwnerTeam, PlannerItem } from "./items";
import type { PlannerLevels } from "./levels";
import type { TeamSprint } from "./release";

/** A planner team with its default team field value (API-TEAM-6): the value a dropped item gets when it owns none. */
export interface ParentDropTeam extends OwnerTeam {
  defaultValue?: string | null;
}

/** The dropped requirement or bug, with its team field value as read. */
export type ParentDropItem = Pick<
  PlannerItem,
  "id" | "type" | "state" | "iterationPath" | "team" | "parentId" | "level" | "outside"
> & { teamValue?: string };

/** The Feature (or other card level item) it is dropped on. */
export type ParentDropTarget = Pick<PlannerItem, "id" | "type" | "outside"> & {
  teamValue?: string;
};

/** A Task of the dropped item, read fresh. */
export interface ParentDropTask {
  id: number;
  type: string;
  state: string;
  iterationPath: string;
  teamValue?: string;
  /** The requirement or bug it belongs to. */
  parentId: number;
}

export interface ParentDropInput {
  process: ProcessModel;
  levels: PlannerLevels;
  item: ParentDropItem;
  parent: ParentDropTarget;
  /** The lane the Feature card was dropped in (the team's name). */
  lane: string;
  teams: readonly ParentDropTeam[];
  /** Every planner sprint, any team. */
  sprints: readonly TeamSprint[];
  tasks: readonly ParentDropTask[];
}

export interface ParentDropTaskMove {
  id: number;
  teamValue?: { old: string; new: string };
  to?: TeamSprint;
}

export interface ParentDrop {
  id: number;
  oldParent?: number;
  newParent: number;
  /** The parent changes; false when only the lane changes (the item is under the Feature already). */
  reparent: boolean;
  teamValue?: { old: string; new: string };
  /** The target team's sprint; none when the item keeps its iteration. */
  to?: TeamSprint;
  tasks: ParentDropTaskMove[];
  /** Why the drop is refused; the rest is then empty. */
  refused?: string;
}

const same = (a: string | undefined, b: string | undefined): boolean =>
  (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();

const owns = (team: ParentDropTeam, value: string | undefined): boolean =>
  value !== undefined &&
  team.areas.some((area) => pathIsUnder(value, area.value, area.includeChildren));

/** The team field value an item takes in the lane: the Feature's when the team owns it, else the team's default. */
export function laneValue(
  team: ParentDropTeam,
  featureValue: string | undefined,
): string | undefined {
  if (featureValue && owns(team, featureValue)) return featureValue;
  const fallback = team.defaultValue?.trim();
  return fallback ? fallback : undefined;
}

export function parentDrop(input: ParentDropInput): ParentDrop {
  const { item, parent, lane } = input;
  const base: ParentDrop = {
    id: item.id,
    ...(item.parentId === undefined ? {} : { oldParent: item.parentId }),
    newParent: parent.id,
    reparent: item.parentId !== parent.id,
    tasks: [],
  };
  const refuse = (refused: string): ParentDrop => ({ ...base, tasks: [], refused });

  const cardTypes = input.levels.card?.types ?? [];
  if (parent.outside || !cardTypes.some((t) => same(t, parent.type))) {
    return refuse("Only an item of the card level can be the parent here.");
  }
  if (
    item.outside ||
    item.team === undefined ||
    (item.level !== "requirement" && item.level !== "bug")
  ) {
    return refuse(
      `#${String(item.id)}: only the requirements and bugs of a planner team can get a new parent.`,
    );
  }
  const target = input.teams.find((team) => team.name === lane);
  if (!target) return refuse(`${lane} is not a planner team.`);
  const teamChange = item.team !== lane;
  if (!base.reparent && !teamChange) return refuse(`It is under #${String(parent.id)} already.`);

  const drop: ParentDrop = { ...base };
  let oldSprint: TeamSprint | undefined;
  if (teamChange) {
    const value = laneValue(target, parent.teamValue);
    if (value === undefined) return refuse(`${lane} has no default value for its team field.`);
    if (!same(value, item.teamValue)) {
      drop.teamValue = { old: item.teamValue ?? "", new: value };
    }
    // The sprint of the target team that holds the start day of the item's current sprint; no sprint: it stays.
    // So does one in the release iteration, which says nothing about when (060/FR-013).
    const current =
      input.sprints.find((s) => s.team === item.team && samePath(s.path, item.iterationPath)) ??
      input.sprints.find((s) => samePath(s.path, item.iterationPath));
    if (current && !current.wholeRelease) {
      oldSprint = current;
      const to = sprintAtDay(
        input.sprints.filter((s) => s.team === lane),
        current.start,
      );
      if (!to)
        return refuse(`#${String(item.id)}: ${lane} has no sprint on ${current.name}'s first day.`);
      if (to.projected) return refuse(`#${String(item.id)}: ${to.name} is not created yet.`);
      if (!samePath(to.path, item.iterationPath)) drop.to = to;
    }
  }
  if (teamChange) {
    for (const task of input.tasks) {
      if (task.parentId !== item.id) continue;
      const move: ParentDropTaskMove = { id: task.id };
      const open = !isClosed(classify(input.process, task.type, task.state));
      if (drop.teamValue && open && same(task.teamValue, drop.teamValue.old)) {
        move.teamValue = drop.teamValue;
      }
      if (
        drop.to &&
        oldSprint &&
        classify(input.process, task.type, task.state) === "Proposed" &&
        !samePath(task.iterationPath, drop.to.path)
      ) {
        move.to = drop.to;
      }
      if (move.teamValue || move.to) drop.tasks.push(move);
    }
  }
  if (!drop.reparent && !drop.teamValue && !drop.to) return refuse("Nothing changes.");
  return drop;
}
