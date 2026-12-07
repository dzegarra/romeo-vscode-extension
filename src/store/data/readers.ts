import type { Gateway } from "../../azdo/gateway";
import { RequestLog } from "../../azdo/requestLog";
import { DataLayer, dataLayerFor } from "./dataLayer";
import { Reader, type ReadFn } from "./reader";

// One Reader per organization (and gateway), over that organization's data layer, so the stores
// share rows and the reads in flight (036/FR-001, FR-003).

const readers = new WeakMap<Gateway, Map<string, Reader>>();

export function readerFor(org: string, gateway: Gateway): Reader {
  let byOrg = readers.get(gateway);
  if (!byOrg) readers.set(gateway, (byOrg = new Map()));
  let reader = byOrg.get(org);
  if (!reader) {
    reader = new Reader(dataLayerFor(org), gateway, gateway.log);
    byOrg.set(org, reader);
  }
  return reader;
}

/** A Reader over a layer of its own and a read function (stores built without a gateway: tests). */
export function readerOver(org: string, read: ReadFn, now?: () => number): Reader {
  return new Reader(
    new DataLayer(org),
    undefined as unknown as Gateway,
    new RequestLog(),
    now,
    read,
  );
}

/** What a store takes to read: the reader of an organization, or (tests) a read function. */
export interface ReaderDeps {
  reader?: (org: string) => Reader;
  read?: ReadFn;
  now?: () => number;
}

/** The Reader of an organization for a store: from `deps.reader`, else one over `deps.read`. */
export class Readers {
  private readonly own = new Map<string, Reader>();

  constructor(private readonly deps: ReaderDeps) {}

  of(org: string): Reader {
    if (this.deps.reader) return this.deps.reader(org);
    let r = this.own.get(org);
    if (!r) this.own.set(org, (r = readerOver(org, this.deps.read!, this.deps.now)));
    return r;
  }
}

/**
 * Subscribes to the work-item rows of an organization and calls `fn` once per microtask with the
 * ids that changed meanwhile (a view rebuilding its model); `shown` (when given) keeps only the
 * ids the view shows. Dispose to unsubscribe.
 */
export function watchWorkItems(
  reader: Reader,
  fn: (ids: ReadonlySet<number>) => void,
  shown?: () => ReadonlySet<number> | undefined,
): { dispose(): void } {
  let queued = false;
  let disposed = false;
  const ids = new Set<number>();
  const sub = reader.collections.workItems.subscribeChanges((changes) => {
    const keep = shown?.();
    for (const c of changes) if (!keep || keep.has(c.value.id)) ids.add(c.value.id);
    if (queued || ids.size === 0) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      const batch = new Set(ids);
      ids.clear();
      if (!disposed && batch.size > 0) fn(batch);
    });
  });
  return {
    dispose: () => {
      disposed = true;
      sub.unsubscribe();
    },
  };
}
