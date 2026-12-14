// The fold of the sprint overlap notice (046, FR-008): kept for the session, keyed by the overlaps' text.
// Plans reloaded after a write keep it; other overlaps or the reader's Refresh show the notice again.
import { useCallback, useState } from "react";
import type { SprintOverlap } from "../../core/planner/cadences.ts";
import type { NestedSelection } from "../../core/planner/release.ts";

export const overlapKey = (overlaps: readonly SprintOverlap[]): string =>
  JSON.stringify(overlaps.map((o) => [o.team, o.kind, o.kept, o.others, o.from, o.to]));

/** The key the notice was folded on, if any. */
export const isOverlapFolded = (
  foldedKey: string | undefined,
  overlaps: readonly SprintOverlap[],
): boolean => foldedKey !== undefined && foldedKey === overlapKey(overlaps);

export const nestedKey = (nested: readonly NestedSelection[]): string =>
  JSON.stringify(nested.map((n) => [n.team, n.outer, n.inner]));

/** `[folded, toggle, unfold]` of a notice folded for the session on `key`. */
function useKeyFold(key: string): [boolean, () => void, () => void] {
  const [foldedKey, setFoldedKey] = useState<string | undefined>();
  const folded = foldedKey !== undefined && foldedKey === key;
  const toggle = useCallback(() => setFoldedKey(folded ? undefined : key), [folded, key]);
  const unfold = useCallback(() => setFoldedKey(undefined), []);
  return [folded, toggle, unfold];
}

/** `[folded, toggle, unfold]` for the notice; call `unfold` on the reader's Refresh. */
export const useOverlapFold = (overlaps: readonly SprintOverlap[]) =>
  useKeyFold(overlapKey(overlaps));

/** The same for the nested-selection error (050): other nested pairs show it again. */
export const useNestedFold = (nested: readonly NestedSelection[]) => useKeyFold(nestedKey(nested));
