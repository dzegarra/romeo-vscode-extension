// "Show in Release planner" (042/FR-014 to FR-016): the release of an iteration, whether the board draws an item,
// and why it does not. Levels and state categories come from the process metadata (constitution I). Pure.
import type { WorkItem } from "../myWork/model";
import type { ProcessModel } from "../process/model";
import { includesName } from "../process/names";
import { classify } from "../process/stateCategory";
import { pathIsUnder } from "../sprints/paths";
import { teamOfItem, type ItemLevel, type OwnerTeam } from "./items";
import { plannerLevelOfType, type PlannerLevels } from "./levels";
import type { Release, ReleaseNode } from "./release";

/** The deepest node of the release menu at or above the iteration (FR-015); none: undefined. */
export function releaseOfIteration(
  releases: readonly ReleaseNode[],
  iterationPath: string,
): Release | undefined {
  let best: ReleaseNode | undefined;
  for (const node of releases) {
    if (!pathIsUnder(iterationPath, node.path, true)) continue;
    if (!best || node.depth > best.depth) best = node;
  }
  return best ? { kind: "node", path: best.path } : undefined;
}

/** A drawn item as the snapshot has it. */
export interface BoardItem {
  id: number;
  level: ItemLevel;
  lane?: string;
  outside?: boolean;
  parentId?: number;
}

const isCardItem = (i: BoardItem): boolean => i.level === "requirement" || i.level === "bug";

/**
 * The level of the item as the board draws it; undefined when it does not. A requirement or bug needs a lane and
 * to be in the plan's scope; a card also has a box when it is that with no item anywhere; a card or group is drawn
 * around the items below it, whatever it is itself.
 */
export function boardLevelOf(items: readonly BoardItem[], id: number): ItemLevel | undefined {
  const byId = new Map(items.map((i) => [i.id, i]));
  const item = byId.get(id);
  if (!item) return undefined;
  const own = item.outside !== true && item.lane !== undefined;
  if (isCardItem(item)) return own ? item.level : undefined;
  if (own && item.level === "card") return item.level;
  for (const child of items) {
    if (!isCardItem(child) || child.outside || child.lane === undefined) continue;
    const seen = new Set<number>();
    let parent = child.parentId;
    while (parent !== undefined && !seen.has(parent)) {
      if (parent === id) return item.level;
      seen.add(parent);
      parent = byId.get(parent)?.parentId;
    }
  }
  return undefined;
}

/** FR-014: a requirement or bug shows its chain; a card or group is lit alone. */
export const showsChain = (level: ItemLevel): boolean => level === "requirement" || level === "bug";

const text = (v: unknown): string => (typeof v === "string" ? v : "");

/** The parent that stands for a task (by the task level of the backlog); `null`: the item is not a task. */
export function taskParentOf(levels: PlannerLevels, item: WorkItem): number | undefined | null {
  if (!levels.task || !includesName(levels.task.types, text(item.fields["System.WorkItemType"])))
    return null;
  const parent = item.fields["System.Parent"];
  return typeof parent === "number" ? parent : undefined;
}

/** What is known of an item that was asked for. */
export interface ShowTarget {
  id: number;
  iterationPath: string;
  removed: boolean;
  /** Its type is on a level the planner draws. */
  planned: boolean;
  /** A planner team owns its team field value; always true for a card or group, drawn around the items below it. */
  owned: boolean;
}

export function showTarget(
  item: WorkItem,
  context: { process: ProcessModel; levels: PlannerLevels; teams: readonly OwnerTeam[] },
): ShowTarget {
  const type = text(item.fields["System.WorkItemType"]);
  const level = plannerLevelOfType(context.levels, type);
  return {
    id: item.id,
    iterationPath: text(item.fields["System.IterationPath"]),
    removed: classify(context.process, type, text(item.fields["System.State"])) === "Removed",
    planned: level !== undefined,
    owned:
      level === "card" || level === "group" || teamOfItem(context.teams, item.fields) !== undefined,
  };
}

/**
 * FR-016: the line for an item the board does not draw; `target` undefined: it could not be read. `releasable`:
 * a release of the menu holds its iteration.
 */
export function notOnBoardText(
  id: number,
  target: ShowTarget | undefined,
  releasable: boolean,
): string {
  const base = `Work item ${String(id)} is not on the planner's board`;
  if (target?.removed) return `${base}: it is Removed.`;
  if (!target?.planned) return `${base}.`;
  if (!releasable)
    return `${base}: its iteration, ${target.iterationPath.split("\\").pop() ?? ""}, is in no release the planner can show.`;
  if (!target.owned) return `${base}: it is in an area no planner team owns.`;
  return `${base}.`;
}
