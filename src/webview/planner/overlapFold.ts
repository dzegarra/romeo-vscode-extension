// The fold of the sprint overlap notice (046, FR-008): kept for the session, keyed by the overlaps' text.
// Plans reloaded after a write keep it; other overlaps or the reader's Refresh show the notice again.
import { useCallback, useState } from "react";
import type { SprintOverlap } from "../../core/planner/cadences.ts";

export const overlapKey = (overlaps: readonly SprintOverlap[]): string =>
  JSON.stringify(overlaps.map((o) => [o.team, o.kind, o.kept, o.others, o.from, o.to]));

/** The key the notice was folded on, if any. */
export const isOverlapFolded = (
  foldedKey: string | undefined,
  overlaps: readonly SprintOverlap[],
): boolean => foldedKey !== undefined && foldedKey === overlapKey(overlaps);

/** `[folded, toggle, unfold]` for the notice; call `unfold` on the reader's Refresh. */
export function useOverlapFold(
  overlaps: readonly SprintOverlap[],
): [boolean, () => void, () => void] {
  const [foldedKey, setFoldedKey] = useState<string | undefined>();
  const folded = isOverlapFolded(foldedKey, overlaps);
  const toggle = useCallback(
    () => setFoldedKey(folded ? undefined : overlapKey(overlaps)),
    [folded, overlaps],
  );
  const unfold = useCallback(() => setFoldedKey(undefined), []);
  return [folded, toggle, unfold];
}
