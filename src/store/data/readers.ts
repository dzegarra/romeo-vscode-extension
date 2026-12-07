import type { Gateway } from "../../azdo/gateway";
import { RequestLog } from "../../azdo/requestLog";
import { DataLayer, dataLayerFor } from "./dataLayer";
import type { UpdateStateResult } from "../../azdo/endpoints/wit";
import type { BatchItem } from "../../azdo/batch";
import { linksFromRelations } from "../../core/data/links";
import { itemAnswer } from "./items";
import { Reader, type ReadFn } from "./reader";
import {
  CONFLICT_REASON,
  createWriter,
  gatewaySender,
  type WriteResult,
  type Writer,
  type WriterDeps,
} from "./writes";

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

// One Writer per organization (and gateway), built here beside the Reader: the one write path
// (036/FR-013). `notify` is the host's `window.showWarningMessage`; the first call per
// organization fixes it. `share` (when given) builds the organization's sharing of answered
// writes with the other windows (FR-013 last sentence, `writeShare.ts`).
const writers = new WeakMap<Gateway, Map<string, Writer>>();

export function writerFor(
  org: string,
  gateway: Gateway,
  notify: (message: string) => void,
  share?: (layer: DataLayer) => WriterDeps["onAnswered"],
): Writer {
  let byOrg = writers.get(gateway);
  if (!byOrg) writers.set(gateway, (byOrg = new Map()));
  let writer = byOrg.get(org);
  if (!writer) {
    const reader = readerFor(org, gateway);
    const onAnswered = share?.(reader.layer);
    writer = createWriter(reader.layer, {
      send: gatewaySender(gateway, org),
      notify,
      reader,
      ...(onAnswered ? { onAnswered } : {}),
    });
    byOrg.set(org, writer);
  }
  return writer;
}

/** A Writer over a reader's layer and a send function (stores built without a gateway: tests). */
export function writerOver(
  reader: Reader,
  send: WriterDeps["send"],
  notify: (message: string) => void = () => {},
  now?: () => number,
): Writer {
  return createWriter(reader.layer, { send, notify, reader, ...(now ? { now } : {}) });
}

/** What a store takes to write: the writer of an organization, or (tests) a send function. */
export interface WriterSource {
  writer?: (org: string) => Writer;
  send?: WriterDeps["send"];
  notify?: (message: string) => void;
}

/** The Writer of an organization for a store: from `deps.writer`, else one over its reader and `deps.send`. */
export class Writers {
  private readonly own = new Map<string, Writer>();

  constructor(
    private readonly readers: Readers,
    private readonly deps: WriterSource,
    private readonly now?: () => number,
  ) {}

  of(org: string): Writer | undefined {
    if (this.deps.writer) return this.deps.writer(org);
    if (!this.deps.send) return undefined;
    let w = this.own.get(org);
    if (!w)
      this.own.set(
        org,
        (w = writerOver(this.readers.of(org), this.deps.send, this.deps.notify, this.now)),
      );
    return w;
  }
}

/** A write's result as the endpoint functions answered (`{ok, item}` or `{ok:false, error}`). */
export function toUpdateResult(r: WriteResult): UpdateStateResult {
  if (r.ok) return { ok: true, item: r.item };
  return {
    ok: false,
    error:
      r.reason === CONFLICT_REASON ? { kind: "conflict" } : { kind: "refused", message: r.reason },
  };
}

/** An item read outside the reader (a menu's fresh read) lands in the layer, links included. */
export function landItem(reader: Reader, item: BatchItem, now = Date.now()): void {
  const { answer, project } = itemAnswer(item, now);
  const written = reader.collections.applyAnswers([{ answer, project }]);
  if (answer.relations && written.includes(item.id)) {
    reader.collections.removeLinksOf([item.id]);
    reader.collections.applyLinks(linksFromRelations(reader.org, item.id, answer.relations));
  }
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
