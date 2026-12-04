// "Reopened" (029 FR-008): by the type's state order, category first and then the order of the
// states in the process, never by state names alone. Pure.

import type { ProcessModel, StateCategory } from "../process/model";
import { sameName } from "../process/names";
import { typeInfo } from "../process/processModel";

export type { Classified } from "../process/model";

const ORDER: Partial<Record<StateCategory, number>> = {
  Proposed: 0,
  InProgress: 1,
  Resolved: 2,
  Completed: 3,
};

/** Where a state stands in its type: by category (Proposed < InProgress < Resolved < Completed),
 * then by the process order of the states inside a category. Removed and unknown states: none. */
export function statePosition(
  model: ProcessModel | undefined,
  type: string,
  state: string,
): number | undefined {
  const states = model ? (typeInfo(model, type)?.states ?? []) : [];
  const index = states.findIndex((s) => sameName(s.name, state));
  const rank = index < 0 ? undefined : ORDER[states[index]!.category];
  return rank === undefined ? undefined : rank * states.length + index;
}

/** True when `current` comes before the earliest of the entry's states (positions from `statePosition`).
 * The same state, a later one, Removed and unknown ones: false. */
export function isReopened(
  entryPositions: readonly (number | undefined)[],
  current: number | undefined,
): boolean {
  const known = entryPositions.filter((p): p is number => p !== undefined);
  return current !== undefined && known.length > 0 && current < Math.min(...known);
}
