// The release of the planner (FR-002): an iteration node or a date range, its range, the menu of
// nodes and the default. No process, type or team name is known here (constitution I). Pure.
import { nodePathToItemPath, pathIsUnder, samePath } from "../sprints/paths";
import type { Sprint } from "../sprints/model";
import { uniqueSprintLabels } from "../sprints/sprintLabels";
import { nearestDay, parseDay, type Day } from "./dates";

export type Release = { kind: "node"; path: string } | { kind: "range"; start: Day; end: Day };

/** A dated sprint of a planner team; `path` in the work item format (API-TEAM-8). */
export interface TeamSprint {
  team: string;
  path: string;
  name: string;
  /** Unique label (046/FR-004), set by `withSprintLabels`; absent: `name`. */
  label?: string;
  start: Day;
  end: Day;
  projected?: true;
}

/** A node of the iteration tree (API-TEAM-20), `path` in the work item format; dates only when set. */
export interface IterationNode {
  path: string;
  name: string;
  start?: Day;
  end?: Day;
  children: IterationNode[];
}

export interface ReleaseNode {
  path: string;
  name: string;
  depth: number;
}

interface RawNode {
  name: string;
  path: string;
  attributes?: { startDate?: string; finishDate?: string };
  children?: RawNode[];
}

/** The classification-node answer of API-TEAM-20 as an `IterationNode` tree (paths converted, API-TEAM-8). */
export function toIterationTree(raw: RawNode): IterationNode {
  return {
    path: nodePathToItemPath(raw.path),
    name: raw.name,
    start: nearestDay(raw.attributes?.startDate),
    end: nearestDay(raw.attributes?.finishDate),
    children: (raw.children ?? []).map(toIterationTree),
  };
}

/** The dated sprints of a team as team sprints; sprints without dates (API-TEAM-10) or ending before they start are dropped. */
export function toTeamSprints(team: string, sprints: readonly Sprint[]): TeamSprint[] {
  return sprints.flatMap((s) => {
    const start = parseDay(s.start);
    const end = parseDay(s.finish);
    return start === undefined || end === undefined || end < start
      ? []
      : [{ team, path: s.path, name: s.name, start, end }];
  });
}

function findNode(nodes: readonly IterationNode[], path: string): IterationNode | undefined {
  for (const n of nodes) {
    if (samePath(n.path, path)) return n;
    const inner = findNode(n.children, path);
    if (inner) return inner;
  }
  return undefined;
}

/** The sprints that are in the release: at or under the node at any depth (the node's own sprint included), or overlapping the range. */
export function sprintsInRelease(release: Release, sprints: readonly TeamSprint[]): TeamSprint[] {
  return release.kind === "node"
    ? sprints.filter((s) => pathIsUnder(s.path, release.path, true))
    : sprints.filter((s) => s.start <= release.end && s.end >= release.start);
}

/** A team whose selected iterations nest (FR-005); `outer` holds `inner`. */
export interface NestedSelection {
  team: string;
  /** Full path. */
  outer: string;
  /** Full path; the first one found under `outer`. */
  inner: string;
}

/** Why a nested team takes no drop (FR-007). */
export const nestedReason = (n: NestedSelection): string =>
  `${n.team} selects ${n.outer} and ${n.inner}, which is under it: fix it in Project settings \u2192 Team configuration \u2192 Iterations.`;

/** The reason a lane takes no drop, when its team is nested. */
export const nestedRefusal = (
  nested: readonly NestedSelection[] | undefined,
  lane: string,
): string | undefined => {
  const n = nested?.find((x) => x.team === lane);
  return n ? nestedReason(n) : undefined;
};

/** The nested pairs among one team's sprints: one entry per outer path, with its first inner path. */
export function nestedSelections(team: string, sprints: readonly TeamSprint[]): NestedSelection[] {
  const paths = [
    ...new Map(sprints.filter((s) => s.team === team).map((s) => [s.path.toLowerCase(), s.path])),
  ].map(([, path]) => path);
  return paths.flatMap((outer) => {
    const inner = paths.find((p) => !samePath(p, outer) && pathIsUnder(p, outer, true));
    return inner === undefined ? [] : [{ team, outer, inner }];
  });
}

/**
 * The days a release covers: the span of its sprints, widened by the node's own dates when set. A range is
 * itself. Undefined for a node with no sprints and no dates.
 */
export function releaseRange(
  release: Release,
  sprints: readonly TeamSprint[],
  tree: readonly IterationNode[] = [],
): { start: Day; end: Day } | undefined {
  if (release.kind === "range") return { start: release.start, end: release.end };
  const starts = sprintsInRelease(release, sprints).map((s) => s.start);
  const ends = sprintsInRelease(release, sprints).map((s) => s.end);
  const node = findNode(tree, release.path);
  if (node?.start !== undefined) starts.push(node.start);
  if (node?.end !== undefined) ends.push(node.end);
  if (starts.length === 0 || ends.length === 0) return undefined;
  return { start: Math.min(...starts), end: Math.max(...ends) };
}

/** The release menu: nodes of the tree that hold sprints of the planner teams (at any depth), in tree order. */
export function releaseNodes(
  tree: readonly IterationNode[],
  sprints: readonly TeamSprint[],
): ReleaseNode[] {
  const out: ReleaseNode[] = [];
  const walk = (nodes: readonly IterationNode[], depth: number): void => {
    for (const n of nodes) {
      if (sprints.some((s) => pathIsUnder(s.path, n.path, true) && !samePath(s.path, n.path))) {
        out.push({ path: n.path, name: n.name, depth });
      }
      walk(n.children, depth + 1);
    }
  };
  walk(tree, 0);
  return out;
}

/**
 * The release opened first: the `planner.release` setting when it is a node of the menu, else the node
 * holding the current sprint of the first planner team, else the one holding its last sprint (PLANNER-29).
 */
export function defaultRelease(input: {
  setting?: string;
  tree: readonly IterationNode[];
  sprints: readonly TeamSprint[];
  firstTeam?: string;
  today: Day;
}): Release | undefined {
  const nodes = releaseNodes(input.tree, input.sprints);
  const configured = input.setting?.trim();
  const named = configured ? nodes.find((n) => samePath(n.path, configured)) : undefined;
  if (named) return { kind: "node", path: named.path };
  const own = input.sprints.filter((s) => s.team === input.firstTeam);
  const sprint =
    own.find((s) => s.start <= input.today && input.today <= s.end) ??
    [...own].sort((a, b) => b.end - a.end)[0];
  if (!sprint) return undefined;
  const holder = nodes
    .filter((n) => pathIsUnder(sprint.path, n.path, true) && !samePath(sprint.path, n.path))
    .sort((a, b) => b.depth - a.depth)[0];
  return holder ? { kind: "node", path: holder.path } : undefined;
}

/**
 * The sprints with their FR-004 label: computed over all the given sprints of the planner teams in the release
 * (before any trimming), so a dropped twin still makes the other's label unique. Projected sprints are left as is.
 */
export function withSprintLabels(sprints: readonly TeamSprint[]): TeamSprint[] {
  const labels = uniqueSprintLabels(sprints.filter((s) => !s.projected));
  return sprints.map((s) => {
    const label = s.projected ? undefined : labels.get(s.path.toLowerCase());
    return label === undefined ? s : { ...s, label };
  });
}
