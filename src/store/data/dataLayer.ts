import { QueryClient } from "@tanstack/query-core";
import { createCollections, type Collections } from "./collections";

// One data layer per organization (036/FR-001): its collections and its query client.

/** Unused rows go after 10 minutes (FR-006). */
export const UNUSED_TTL_MS = 10 * 60_000;
const SWEEP_EVERY_MS = 60_000;

export class DataLayer {
  readonly collections: Collections;
  readonly queryClient = new QueryClient();

  /** Ids each owner (a store, a view) says it uses, and when each id was last used (FR-006). */
  private readonly owners = new Map<string, ReadonlySet<number>>();
  private readonly lastUsed = new Map<number, number>();
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(
    readonly org: string,
    private readonly now: () => number = Date.now,
  ) {
    this.collections = createCollections(org);
  }

  /** The owner uses exactly these ids now (replaces its earlier list). */
  use(owner: string, ids: Iterable<number>): void {
    const set = new Set(ids);
    this.owners.set(owner, set);
    const t = this.now();
    for (const id of set) this.lastUsed.set(id, t);
    if (!this.timer) {
      this.timer = setInterval(() => this.sweep(), SWEEP_EVERY_MS);
      this.timer.unref?.();
    }
  }

  /** A one-shot read used these ids now: their 10 minutes start over (no owner holds them). */
  touch(ids: Iterable<number>): void {
    const t = this.now();
    for (const id of ids) this.lastUsed.set(id, t);
  }

  /** The owner closed: its ids start their 10 minutes. */
  release(owner: string): void {
    const set = this.owners.get(owner);
    if (!set) return;
    this.owners.delete(owner);
    const t = this.now();
    for (const id of set) this.lastUsed.set(id, t);
  }

  /** Drops the work items (and their links) no owner and no held query uses, unused for 10 minutes. */
  sweep(): number[] {
    const t = this.now();
    const used = new Set<number>();
    for (const ids of this.owners.values()) for (const id of ids) used.add(id);
    for (const q of this.collections.queries.values()) for (const id of q.ids) used.add(id);
    const gone: number[] = [];
    for (const row of this.collections.workItems.values()) {
      if (used.has(row.id)) {
        this.lastUsed.set(row.id, t);
        continue;
      }
      const last = this.lastUsed.get(row.id);
      if (last === undefined) this.lastUsed.set(row.id, t);
      else if (t - last >= UNUSED_TTL_MS) gone.push(row.id);
    }
    if (gone.length > 0) {
      this.collections.removeLinksOf(gone);
      this.collections.removeWorkItems(gone);
      for (const id of gone) this.lastUsed.delete(id);
    }
    return gone;
  }

  /** Sign-out, change of account, "Clear the cache": rows and cached reads go (FR-017). */
  clear(): void {
    this.collections.clear();
    this.queryClient.clear();
    this.lastUsed.clear();
  }
}

const layers = new Map<string, DataLayer>();

export function dataLayerFor(org: string): DataLayer {
  let layer = layers.get(org);
  if (!layer) {
    layer = new DataLayer(org);
    layers.set(org, layer);
  }
  return layer;
}

/** Clears every organization's layer (FR-017). */
export function clearAll(): void {
  for (const layer of layers.values()) layer.clear();
}

/** Tests: forget all layers. */
export function resetRegistry(): void {
  layers.clear();
}
