import { mapLimit } from "./concurrency";

// Azure DevOps answers that can no longer change, kept on disk so a restart of VS Code does not
// ask for them again (006/FR-005): a work item read as of a past moment, the updates of a work
// item up to a revision (API-WI-5, API-WI-6), later closed pull requests and finished runs.
// Never tokens, never answers that may still change (WIQL answers, current work items).
//
// The store is optional: without one (tests, before activation) every read goes to the network.
// A failing disk never fails a read: it is a miss, and writes are never awaited.

/** What is kept with an answer to tell whether it is still good: a revision, a commit, a status. */
export type DiskMetadata = Readonly<Record<string, number | string | boolean | undefined>>;

export interface DiskEntry {
  data: unknown;
  metadata: DiskMetadata;
}

export interface DiskStore {
  /** The entry, undefined or a rejection when it is not kept (both are misses). */
  get(key: string): Promise<DiskEntry | undefined>;
  put(key: string, data: unknown, metadata: DiskMetadata): Promise<void>;
}

/** Bumped when the shape of a kept answer changes: older entries are no longer found (and pruned). */
export const DISK_FORMAT = "v1";

/** One key per thing read (not per version of it), so a newer answer replaces the older one. */
export const diskKey = (org: string, project: string, kind: string, id: number | string): string =>
  `${DISK_FORMAT}:${org.toLowerCase()}:${project.toLowerCase()}:${kind}:${String(id)}`;

/** The kind part of a key (`workitem`, `copy`...): nothing a person wrote. */
const kindOf = (key: string): string => key.split(":")[3] ?? "";

export interface ReadThrough<T> {
  /** Undefined: the answer may still change; no disk read nor write. */
  key: string | undefined;
  /** The kept answer is good for this read. */
  accept: (metadata: DiskMetadata) => boolean;
  read: () => Promise<T>;
  /** The metadata to keep a fresh answer with, or undefined when it may still change (not kept). */
  keep: (value: T) => DiskMetadata | undefined;
}

export interface ReadManyThrough<T> {
  ids: readonly number[];
  /** The key of an id; undefined: the answers may still change. */
  key: ((id: number) => string) | undefined;
  /** Ids per request: the hits counted are the requests saved, not the answers. */
  perRequest: number;
  /** Reads the ids not kept (in one or a few batch requests). */
  read: (missing: number[]) => Promise<Map<number, T>>;
  keep: (value: T) => DiskMetadata | undefined;
}

/** Disk entries read or written at once: thousands of open files can run out of handles. */
const DISK_IN_FLIGHT = 32;

export class DiskCache {
  constructor(
    private store: DiskStore | undefined,
    /** Called once per request saved, for the usage report and the request log (kind and ids of the hit). */
    private readonly onHit: (info: { ids: number; path: string }) => void = () => undefined,
  ) {}

  setStore(store: DiskStore | undefined): void {
    this.store = store;
  }

  /** The kept answer when it is still good, otherwise the network one (kept when final). */
  async readThrough<T>({ key, accept, read, keep }: ReadThrough<T>): Promise<T> {
    const store = this.store;
    if (!store || key === undefined) return read();
    const kept = await store.get(key).catch(() => undefined);
    if (kept && accept(kept.metadata)) {
      this.onHit({ ids: 1, path: kindOf(key) });
      return kept.data as T;
    }
    const value = await read();
    const metadata = keep(value);
    if (metadata) void store.put(key, value, metadata).catch(() => undefined);
    return value;
  }

  /** The kept answer when there is one and it is still good; never the network. */
  async readKept<T>({
    key,
    accept,
  }: Pick<ReadThrough<T>, "key" | "accept">): Promise<T | undefined> {
    const store = this.store;
    if (!store || key === undefined) return undefined;
    const kept = await store.get(key).catch(() => undefined);
    if (!kept || !accept(kept.metadata)) return undefined;
    this.onHit({ ids: 1, path: kindOf(key) });
    return kept.data as T;
  }

  /** `readThrough` for a batch read: the ids kept come from disk, only the others are read. */
  async readManyThrough<T>({
    ids,
    key,
    perRequest,
    read,
    keep,
  }: ReadManyThrough<T>): Promise<Map<number, T>> {
    const store = this.store;
    if (!store || !key) return read([...ids]);
    const kept = await mapLimit(ids, DISK_IN_FLIGHT, (id) =>
      store.get(key(id)).catch(() => undefined),
    );
    const found = new Map<number, T>();
    kept.forEach((entry, i) => {
      const id = ids[i];
      if (id !== undefined && entry.status === "fulfilled" && entry.value)
        found.set(id, entry.value.data as T);
    });
    const missing = ids.filter((id) => !found.has(id));
    // One hit per request saved: 250 ids at 200 a request are 2 requests, 1 when only 50 are missing.
    const saved = Math.ceil(ids.length / perRequest) - Math.ceil(missing.length / perRequest);
    for (let i = 0; i < saved; i++) this.onHit({ ids: found.size, path: kindOf(key(ids[0]!)) });
    const fresh = missing.length ? await read(missing) : new Map<number, T>();
    const toKeep = [...fresh].flatMap(([id, value]) => {
      found.set(id, value);
      const metadata = keep(value);
      return metadata ? [{ id, value, metadata }] : [];
    });
    void mapLimit(toKeep, DISK_IN_FLIGHT, ({ id, value, metadata }) =>
      store.put(key(id), value, metadata).catch(() => undefined),
    );
    return found;
  }
}
