import { parentOf, str, typeOf } from "./fields";
import type { Crumb, WorkItem } from "./model";

// The parents of an item up to the top level, read through System.Parent (004/FR-008), top
// first; stops silently at a parent that was not read (constitution II) and on a cycle.

export function breadcrumb(item: WorkItem, items: ReadonlyMap<number, WorkItem>): Crumb[] {
  const chain: Crumb[] = [];
  const seen = new Set([item.id]);
  let id = parentOf(item);
  while (id !== undefined && !seen.has(id)) {
    const p = items.get(id);
    if (!p) break;
    seen.add(id);
    chain.push({ id, type: typeOf(p), title: str(p, "System.Title") });
    id = parentOf(p);
  }
  return chain.reverse();
}

/** Parent ids still missing to complete every breadcrumb: the next batch of the store (one per level). */
export function missingAncestors(items: ReadonlyMap<number, WorkItem>): number[] {
  const missing = new Set<number>();
  for (const w of items.values()) {
    const p = parentOf(w);
    if (p !== undefined && !items.has(p)) missing.add(p);
  }
  return [...missing].sort((a, b) => a - b);
}
