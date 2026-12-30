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
  /**
   * Projected only: the `Cadence.key` and the start of its projected sprint there (040/FR-015). Absent: a move
   * into it is refused.
   */
  cadence?: { key: string; start: Day };
  /** The release iteration as the one sprint of a release-long team (060/FR-001); set by `sprintsInRelease`. */
  wholeRelease?: true;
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

const isBelow = (path: string, node: string): boolean =>
  pathIsUnder(path, node, true) && !samePath(path, node);

/**
 * The sprints that are in the release: under the node at any depth, or overlapping the range. For a node, a
 * team with none below it gets its own sprint on the node, marked `wholeRelease` (060/FR-001): decided team by
 * team. An undated node is no team sprint, so such a team has none.
 */
export function sprintsInRelease(release: Release, sprints: readonly TeamSprint[]): TeamSprint[] {
  if (release.kind === "range")
    return sprints.filter((s) => s.start <= release.end && s.end >= release.start);
  const split = new Set(sprints.filter((s) => isBelow(s.path, release.path)).map((s) => s.team));
  return sprints.flatMap((s): TeamSprint[] => {
    if (isBelow(s.path, release.path)) return [s];
    return samePath(s.path, release.path) && !split.has(s.team)
      ? [{ ...s, wholeRelease: true }]
      : [];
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

/** A dated sprint of a planner team with iterations below it in the tree (060/FR-004). */
const isSplitSprint = (node: IterationNode, sprints: readonly TeamSprint[]): boolean =>
  node.children.length > 0 && sprints.some((s) => samePath(s.path, node.path));

/**
 * The release menu, in tree order: nodes of the tree that hold sprints of the planner teams (at any depth),
 * and the sprints of theirs that have iterations below them.
 */
export function releaseNodes(
  tree: readonly IterationNode[],
  sprints: readonly TeamSprint[],
): ReleaseNode[] {
  const out: ReleaseNode[] = [];
  const walk = (nodes: readonly IterationNode[], depth: number): void => {
    for (const n of nodes) {
      if (sprints.some((s) => isBelow(s.path, n.path)) || isSplitSprint(n, sprints)) {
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
 * A current sprint with iterations below it is the release itself when the team has no other current one
 * (060/FR-004).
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
  const current = own.filter((s) => s.start <= input.today && input.today <= s.end);
  const isSplit = (s: TeamSprint): boolean => {
    const node = findNode(input.tree, s.path);
    return node !== undefined && isSplitSprint(node, own);
  };
  const leaf = current.find((s) => !isSplit(s));
  const whole = current[0];
  if (!leaf && whole) return { kind: "node", path: whole.path };
  const sprint = leaf ?? [...own].sort((a, b) => b.end - a.end)[0];
  if (!sprint) return undefined;
  const holder = nodes
    .filter((n) => isBelow(sprint.path, n.path))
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
