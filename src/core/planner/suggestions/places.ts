// What an option may move, and the sprints it may go to, by days (043/FR-002, FR-003). Capacity is the load
// book's (loadBook.ts). Pure; no process, type or state name (I).
import { samePath } from "../../sprints/paths";
import type { Day } from "../dates";
import type { PlannerItem } from "../items";
import type { TeamSprint } from "../release";
import { dependencyBadge } from "../risks";

/** A predecessor and its successor. */
export type Pair = readonly [predecessor: number, successor: number];

/**
 * Why an item is never moved or given away, or undefined when it can be: a requirement or Bug of the plan, not
 * started (a state of an unknown category is not open), with a planner team and a sprint.
 */
export function whyNotMovable(item: PlannerItem): string | undefined {
  const id = `#${String(item.id)}`;
  if (item.level !== "requirement" && item.level !== "bug")
    return `${id} is not a card of the plan`;
  if (item.outside) return `${id} is outside the plan`;
  if (item.team === undefined) return `${id} has no planner team`;
  if (!item.open || item.tone !== "new") {
    return `${id} is ${item.state}: started or finished work is never moved`;
  }
  return item.from === undefined || item.wholeRelease ? `${id} has no sprint` : undefined;
}

/** The dependency pairs of the items, under each of their two ends. A link counts from either side. */
export function linkPairs(items: readonly PlannerItem[]): Map<number, Pair[]> {
  const pairs = new Map<string, Pair>();
  const add = (predecessor: number, successor: number): void => {
    pairs.set(`${String(predecessor)}>${String(successor)}`, [predecessor, successor]);
  };
  for (const item of items) {
    for (const id of item.predecessorIds) add(id, item.id);
    for (const id of item.successorIds) add(item.id, id);
  }
  const byEnd = new Map<number, Pair[]>();
  for (const pair of pairs.values()) {
    for (const end of new Set(pair)) {
      const list = byEnd.get(end);
      if (list) list.push(pair);
      else byEnd.set(end, [pair]);
    }
  }
  return byEnd;
}

/** A `late` pair of 032/FR-009, as its badge counts it: both open, by the days of their sprints. */
export function isLatePair(
  predecessor: PlannerItem | undefined,
  successor: PlannerItem | undefined,
): boolean {
  return (
    predecessor?.level === "requirement" &&
    predecessor.open &&
    successor !== undefined &&
    (successor.level === "requirement" || successor.level === "bug") &&
    successor.open &&
    !successor.outside &&
    dependencyBadge(predecessor, successor) === "late"
  );
}

/** The created sprints of a team from its current one (in a gap, the next), in order. */
export function sprintsFromCurrent(
  sprints: readonly TeamSprint[],
  team: string,
  today: Day,
): TeamSprint[] {
  return sprints
    .filter((s) => s.team === team && !s.projected && !s.wholeRelease && s.end >= today)
    .sort((a, b) => a.start - b.start);
}

export interface PlacesContext {
  /** The planner teams' sprints in the release. */
  sprints: readonly TeamSprint[];
  today: Day;
  byId: ReadonlyMap<number, PlannerItem>;
  /** `linkPairs` of the items. */
  pairs: ReadonlyMap<number, readonly Pair[]>;
}

export interface Place {
  sprint: TeamSprint;
  /** Why the item cannot go there; none: it can (capacity aside). */
  refused?: string;
}

/** Why the item in this sprint would make a pair late that is not late now; none: no new late pair. */
function newLatePairs(
  item: PlannerItem,
  sprint: TeamSprint,
  context: PlacesContext,
): string | undefined {
  const moved: PlannerItem = { ...item, from: sprint.start, to: sprint.end + 1 };
  const reasons = (context.pairs.get(item.id) ?? []).flatMap(([p, s]) => {
    const before = isLatePair(context.byId.get(p), context.byId.get(s));
    const at = (id: number): PlannerItem | undefined =>
      id === item.id ? moved : context.byId.get(id);
    return !before && isLatePair(at(p), at(s))
      ? [`#${String(p)} would be planned after #${String(s)}`]
      : [];
  });
  return reasons.length > 0 ? reasons.join(", ") : undefined;
}

/**
 * The sprints a movable item (`whyNotMovable`) may go to: the created ones of its team from the current one, less
 * the one it is in. None for an item with no team.
 */
export function placesOf(item: PlannerItem, context: PlacesContext): Place[] {
  if (item.team === undefined) return [];
  return sprintsFromCurrent(context.sprints, item.team, context.today)
    .filter((sprint) => !samePath(sprint.path, item.iterationPath))
    .map((sprint) => {
      const refused = newLatePairs(item, sprint, context);
      return { sprint, ...(refused ? { refused } : {}) };
    });
}
