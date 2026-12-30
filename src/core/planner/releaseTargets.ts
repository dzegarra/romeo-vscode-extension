// The targets of a move out of the release shown (041/FR-002, FR-003): the iteration tree as rows for
// the picker, and the one test of what is in the release, so the two always agree. Pure.
import { pathIsUnder, samePath } from "../sprints/paths";
import type { Day } from "./dates";
import { sprintsInRelease, type IterationNode, type Release, type TeamSprint } from "./release";

/** One row of the target picker, in tree order; plain data for the page. */
export interface TargetRow {
  /** Work item format (API-TEAM-8). */
  path: string;
  name: string;
  depth: number;
  start?: Day;
  end?: Day;
  /** Ended before today; can still be picked. */
  past: boolean;
  /** False for a row drawn only for the structure: above the release shown. */
  pickable: boolean;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "4 May", as the dialogs of a move write a day. */
export function dayMonth(day: Day | undefined): string {
  if (day === undefined) return "–";
  const date = new Date(day * 86_400_000);
  return `${String(date.getUTCDate())} ${MONTHS[date.getUTCMonth()]!}`;
}

/** "4 May – 26 Jun", or "4 – 15 May" within one month. */
export function daySpan(start: Day, end: Day): string {
  const [from, to] = [new Date(start * 86_400_000), new Date(end * 86_400_000)];
  const sameMonth =
    from.getUTCFullYear() === to.getUTCFullYear() && from.getUTCMonth() === to.getUTCMonth();
  return `${sameMonth ? String(from.getUTCDate()) : dayMonth(start)} – ${dayMonth(end)}`;
}

/** The node of a node release, or the sprints a date range shows. */
const shownPaths = (release: Release, sprints: readonly TeamSprint[]): string[] =>
  release.kind === "node" ? [release.path] : sprintsInRelease(release, sprints).map((s) => s.path);

/**
 * "Is in the release shown" (FR-003): the iteration is the release node or below it or, for a date range,
 * one of the sprints it shows. `sprints` are those of the planner teams.
 */
export function inReleaseShown(
  release: Release,
  sprints: readonly TeamSprint[],
): (iteration: string) => boolean {
  const shown = shownPaths(release, sprints);
  return release.kind === "node"
    ? (iteration) => shown.some((p) => pathIsUnder(iteration, p, true))
    : (iteration) => shown.some((p) => samePath(iteration, p));
}

/**
 * The project iteration tree as the picker's rows (FR-002). What is in the release shown is left out, and
 * the iterations above it cannot be picked. A range's sprint with iterations of its own below stays as a
 * row that cannot be picked, so those keep their place. No `pickable` row: there is nothing to pick.
 */
export function releaseTargets(input: {
  tree: readonly IterationNode[];
  release: Release;
  sprints: readonly TeamSprint[];
  today: Day;
}): TargetRow[] {
  const shown = shownPaths(input.release, input.sprints);
  const inRelease = inReleaseShown(input.release, input.sprints);
  const isAbove = (path: string): boolean =>
    shown.some((p) => !samePath(p, path) && pathIsUnder(p, path, true));
  const walk = (nodes: readonly IterationNode[], depth: number): TargetRow[] =>
    nodes.flatMap((n) => {
      const below = walk(n.children, depth + 1);
      const inside = inRelease(n.path);
      if (inside && below.length === 0) return [];
      const row: TargetRow = {
        path: n.path,
        name: n.name,
        depth,
        ...(n.start === undefined ? {} : { start: n.start }),
        ...(n.end === undefined ? {} : { end: n.end }),
        past: n.end !== undefined && n.end < input.today,
        pickable: !inside && !isAbove(n.path),
      };
      return [row, ...below];
    });
  return walk(input.tree, 0);
}
