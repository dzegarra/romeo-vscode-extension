// What to offer right after the extension moved an item (029 US2, US3). Pure.

import {
  applicableEntries,
  clearCandidates,
  type AppliedEntry,
  type FieldInfo,
  type FillItem,
} from "./entries";
import { isReopened } from "./reopened";
import type { FillEntry } from "./settings";

export type AfterMove =
  | { action: "fill"; applied: AppliedEntry }
  | { action: "clear"; applied: AppliedEntry }
  | { action: "nothing" };

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** `before` and `after` are the item around the move (after = what the PATCH returned);
 * `positionOf(type, state)` is where the state stands in its type (`statePosition`). */
export function afterMove(
  entries: FillEntry[],
  before: Pick<FillItem, "type" | "state">,
  after: FillItem,
  positionOf: (type: string, state: string) => number | undefined,
  typeFields: FieldInfo[] | undefined,
): AfterMove {
  if (same(before.state, after.state)) return { action: "nothing" };
  const fill = applicableEntries(entries, after, typeFields)[0];
  if (fill) return { action: "fill", applied: fill };
  const current = positionOf(after.type, after.state);
  for (const applied of clearCandidates(entries, after, typeFields)) {
    const positions = applied.entry.states.map((s) => positionOf(after.type, s));
    if (isReopened(positions, current)) return { action: "clear", applied };
  }
  return { action: "nothing" };
}
