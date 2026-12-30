// What Undo of a sprint creation does to each iteration, decided from reads made right before (040/FR-013,
// FR-014). Pure. A check that cannot be read counts as used (constitution II); no work item is ever moved.
import type { Day } from "./dates";

/** One write of a creation, as the change log records it (`ChangeLine.sprint`). */
export interface SprintWrite {
  kind: "created" | "added";
  /** The iteration's path, as written. */
  path: string;
  /** The iteration's identifier. */
  id: string;
  start: Day;
  end: Day;
  /** The team's id, on an `added` write. */
  team?: string;
}

/** The writes of one iteration. */
export interface UndoIteration<L> {
  id: string;
  path: string;
  name: string;
  start: Day;
  end: Day;
  /** False: it existed before, so it only leaves the teams it was added to. */
  created: boolean;
  /** The teams it was added to, newest first. */
  teams: string[];
  /** The log lines of this iteration, as given. */
  lines: L[];
}

/** The reads of a created iteration. A missing or `"unreadable"` one counts as used. */
export interface IterationCheck {
  /**
   * `"gone"`: no iteration with this identifier is left. A renamed or moved one is not gone: give it with the
   * path it has now.
   */
  node?:
    | { id: string; path: string; start?: Day; end?: Day; hasChildren: boolean }
    | "gone"
    | "unreadable";
  /** Work items in it or below it. */
  workItems?: number | "unreadable";
  /** Names of the group's teams that have capacity in it. */
  capacity?: readonly string[] | "unreadable";
}

export type SprintUndoDecision =
  /** Delete the node; that also takes it off the teams. */
  | { action: "delete" }
  /** An iteration that existed before: take it off `teams`; nothing to check. */
  | { action: "leave"; teams: string[] }
  /** It stays whole (iteration and teams); `reason` is the line in Changes. */
  | { action: "keep"; reason: string }
  /** Already gone: counts as undone. */
  | { action: "gone" };

/** The iterations of a group's sprint lines (other lines are ignored), newest first. */
export function sprintIterations<L extends { sprint?: SprintWrite }>(
  lines: readonly L[],
): UndoIteration<L>[] {
  const byId = new Map<string, UndoIteration<L>>();
  for (const line of lines) {
    const write = line.sprint;
    if (!write) continue;
    let iteration = byId.get(write.id);
    if (!iteration) {
      const { id, path, start, end } = write;
      const name = path.slice(path.lastIndexOf("\\") + 1);
      iteration = { id, path, name, start, end, created: false, teams: [], lines: [] };
      byId.set(id, iteration);
    }
    iteration.lines.push(line);
    if (write.kind === "created") iteration.created = true;
    else if (write.team !== undefined) iteration.teams.unshift(write.team);
  }
  return [...byId.values()].reverse();
}

const samePath = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** What Undo does with one iteration. `check` is only needed for a created one. */
export function decideSprintUndo(
  iteration: UndoIteration<unknown>,
  check: IterationCheck = {},
): SprintUndoDecision {
  if (!iteration.created) return { action: "leave", teams: iteration.teams };
  const { node, workItems, capacity } = check;
  if (node === "gone") return { action: "gone" };
  const keep = (why: string): SprintUndoDecision => ({
    action: "keep",
    reason: `${iteration.name} ${why}: it stays`,
  });
  const read = typeof node === "object" ? node : undefined;
  if (
    read &&
    (read.id.toLowerCase() !== iteration.id.toLowerCase() ||
      !samePath(read.path, iteration.path) ||
      read.start !== iteration.start ||
      read.end !== iteration.end)
  )
    return keep("was changed since it was created");
  if (typeof workItems === "number" && workItems > 0)
    return keep(`is used by ${workItems} work item${workItems === 1 ? "" : "s"}`);
  if (read?.hasChildren) return keep("has iterations below it");
  if (Array.isArray(capacity) && capacity.length > 0)
    return keep(`has capacity of ${capacity.join(", ")}`);
  if (!read || typeof workItems !== "number" || !Array.isArray(capacity))
    return keep("could not be checked");
  return { action: "delete" };
}
