import type { Classified, StateCategory } from "../process/model";

// Open predecessors of an item (005/FR-004, FR-005): open unless its category is in the
// "done for dependencies" set. A predecessor that cannot be read, or is in a state the process
// no longer has, is counted apart: nothing is claimed about an unknown (constitution II).

export const DEFAULT_DONE_FOR_DEPENDENCIES: readonly StateCategory[] = [
  "Completed",
  "Removed",
  "Resolved",
];

export interface PredecessorState {
  id: number;
  /** undefined when the predecessor cannot be read. */
  category?: Classified;
}

export interface OpenPredecessors {
  open: number[];
  /** Predecessors that could not be read, or whose state is not in the process (counted, not listed). */
  unknown: number;
}

export function openPredecessors(
  predecessors: readonly PredecessorState[],
  ownCategory: Classified,
  done: readonly StateCategory[] = DEFAULT_DONE_FOR_DEPENDENCIES,
): OpenPredecessors {
  // A closed item waits for nothing.
  if (ownCategory === "Completed" || ownCategory === "Removed") return { open: [], unknown: 0 };
  const open: number[] = [];
  let unknown = 0;
  for (const p of predecessors) {
    if (p.category === undefined || p.category === "Unknown") unknown++;
    else if (!done.includes(p.category)) open.push(p.id);
  }
  return { open: open.sort((a, b) => a - b), unknown };
}
