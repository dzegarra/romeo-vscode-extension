// The cards picked with Shift + click on the planner: what a drag moves. They live in the webview and
// travel with the drop as ids (FR-009); the host checks them again. Pure.

/**
 * Shift + click on a card: it joins the picked ones, or leaves them when it was picked. With nothing
 * picked yet, the card whose chain is shown (`chainOf`) is picked too: it was the one selected.
 */
export function togglePick(picked: ReadonlySet<number>, id: number, chainOf?: number): Set<number> {
  const next = new Set(picked);
  if (next.has(id)) {
    next.delete(id);
    return next;
  }
  if (!next.size && chainOf !== undefined && chainOf !== id) next.add(chainOf);
  next.add(id);
  return next;
}

/** The picked ones still on the plan (a reload drops what left it); the same set when none left. */
export function keepPicks(
  picked: ReadonlySet<number>,
  ids: ReadonlySet<number>,
): ReadonlySet<number> {
  const kept = [...picked].filter((id) => ids.has(id));
  return kept.length === picked.size ? picked : new Set(kept);
}

/** The picks after Esc or a click on the empty board. */
export const clearPicks = (): ReadonlySet<number> => new Set();

/**
 * What a press on `id` drags: the picked cards that can move, it first, when it is one of two or more
 * picked; undefined when it is dragged alone.
 */
export function groupOf(
  picked: ReadonlySet<number>,
  id: number,
  movable: (id: number) => boolean,
): number[] | undefined {
  if (picked.size < 2 || !picked.has(id)) return undefined;
  const others = [...picked].filter((other) => other !== id && movable(other));
  return others.length ? [id, ...others] : undefined;
}
