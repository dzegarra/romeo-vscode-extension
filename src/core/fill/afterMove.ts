// What to offer right after the extension moved an item (029 US2, US3). Pure.

import {
  applicableEntries,
  clearCandidates,
  type AppliedEntry,
  type FieldInfo,
  type FillItem,
} from "./entries";
import { isReopened, type Classified } from "./reopened";
import type { FillEntry } from "./settings";

export type AfterMove =
  | { action: "fill"; applied: AppliedEntry }
  | { action: "clear"; applied: AppliedEntry }
  | { action: "nothing" };

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** `before` and `after` are the item around the move (after = what the PATCH returned);
 * `categoryOf(type, state)` is the state category from the process metadata. */
export function afterMove(
  entries: FillEntry[],
  before: Pick<FillItem, "type" | "state">,
  after: FillItem,
  categoryOf: (type: string, state: string) => Classified,
  typeFields: FieldInfo[] | undefined,
): AfterMove {
  if (same(before.state, after.state)) return { action: "nothing" };
  const fill = applicableEntries(entries, after, typeFields)[0];
  if (fill) return { action: "fill", applied: fill };
  const current = categoryOf(after.type, after.state);
  for (const applied of clearCandidates(entries, after, typeFields)) {
    const categories = applied.entry.states.map((s) => categoryOf(after.type, s));
    if (isReopened(categories, current)) return { action: "clear", applied };
  }
  return { action: "nothing" };
}
