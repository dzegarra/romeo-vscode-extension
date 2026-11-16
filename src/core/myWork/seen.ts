import type { MyWorkList, WorkItemCard } from "./model";

// "Changed since you last looked" (004/FR-017, 006/FR-013): the revision of each listed item the
// user last saw, kept per organization as id → revision only. A card gets a dot when its revision
// is higher and the last change was not the user's own. An item seen for the first time is
// recorded as seen, so a first load shows no dots. No request: `System.Rev` and
// `System.ChangedBy` come with the batches the list reads anyway.

/** Item id → the revision the user last saw. */
export type SeenRevisions = Readonly<Record<string, number>>;

export function listedCards(list: MyWorkList): WorkItemCard[] {
  return list.groups.flatMap((g) => [
    ...g.cards.open,
    ...g.cards.closed,
    ...g.other.open,
    ...g.other.closed,
  ]);
}

/** The ids with a dot. */
export function changedIds(list: MyWorkList, seen: SeenRevisions, meId: string): Set<number> {
  const out = new Set<number>();
  for (const c of listedCards(list)) {
    const last = seen[String(c.id)];
    if (last === undefined || c.rev === undefined) continue;
    if (c.rev > last && c.changedById !== meId) out.add(c.id);
  }
  return out;
}

/**
 * After a new list: items seen for the first time are recorded at their revision, and so are
 * items whose last change is the user's own (no dot for it, and none later for a change made
 * before it); entries of items no longer listed are dropped.
 */
export function afterList(list: MyWorkList, seen: SeenRevisions, meId: string): SeenRevisions {
  const out: Record<string, number> = {};
  for (const c of listedCards(list)) {
    if (c.rev === undefined) continue;
    const key = String(c.id);
    const last = seen[key];
    out[key] = last === undefined || c.changedById === meId ? c.rev : last;
  }
  return out;
}

/** The user looked at one item (selected or opened its card). */
export function markSeen(list: MyWorkList, seen: SeenRevisions, id: number): SeenRevisions {
  const card = listedCards(list).find((c) => c.id === id);
  if (card?.rev === undefined || seen[String(id)] === card.rev) return seen;
  return { ...seen, [String(id)]: card.rev };
}

/** **Mark all as seen**. */
export function markAllSeen(list: MyWorkList): SeenRevisions {
  const out: Record<string, number> = {};
  for (const c of listedCards(list)) if (c.rev !== undefined) out[String(c.id)] = c.rev;
  return out;
}

export const sameSeen = (a: SeenRevisions, b: SeenRevisions): boolean => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};
