// "Reopened" (029 FR-008): by state categories, never by state names. Pure.

import type { StateCategory } from "../answers";

export type Classified = StateCategory | "Unknown";

const ORDER: Partial<Record<Classified, number>> = {
  Proposed: 0,
  InProgress: 1,
  Resolved: 2,
  Completed: 3,
};

/** Order Proposed < InProgress < Resolved < Completed; Removed and Unknown have none. */
export function categoryRank(category: Classified): number | undefined {
  return ORDER[category];
}

/** Earliest ranked category of the entry's states (Removed/Unknown ignored); undefined when none. */
export function earliestCategory(categories: Classified[]): number | undefined {
  const ranks = categories.map(categoryRank).filter((r): r is number => r !== undefined);
  return ranks.length ? Math.min(...ranks) : undefined;
}

/** True when `current` comes before the earliest category of the entry's states.
 * Same category (listed or not), later, Removed and Unknown: false. */
export function isReopened(entryStateCategories: Classified[], current: Classified): boolean {
  const rank = categoryRank(current);
  const earliest = earliestCategory(entryStateCategories);
  return rank !== undefined && earliest !== undefined && rank < earliest;
}
