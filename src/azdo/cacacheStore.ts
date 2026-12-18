import * as cacache from "cacache";
import { DISK_FORMAT, type DiskEntry, type DiskMetadata, type DiskStore } from "./diskCache";

// The disk store of diskCache.ts on cacache (npm's own cache: atomic writes, content checked by
// hash, safe when two VS Code windows write at once). One folder in the extension's global
// storage, given by the caller (no vscode import).

const MB = 1024 * 1024;
/** Setting `romeo-azdo.cache.maxSizeMB`: default and bounds (as in package.json). */
export const CACHE_SIZE_MB = { default: 100, min: 10, max: 500 };

/** The size the cache is pruned above; a setting out of bounds is brought back within them. */
export function cacheLimitBytes(setting: unknown): number {
  const mb =
    typeof setting === "number" && Number.isFinite(setting) ? setting : CACHE_SIZE_MB.default;
  return Math.round(Math.min(CACHE_SIZE_MB.max, Math.max(CACHE_SIZE_MB.min, mb))) * MB;
}

export interface CacheInfo {
  entries: number;
  bytes: number;
  maxBytes: number;
}

export interface StoredEntry {
  key: string;
  size: number;
  /** Epoch ms of the write. */
  time: number;
}

/** The entries to remove: those of an older format, then the oldest until the rest fits. */
export function entriesToPrune(entries: readonly StoredEntry[], maxBytes: number): string[] {
  const current = entries.filter((e) => e.key.startsWith(`${DISK_FORMAT}:`));
  const old = entries.filter((e) => !e.key.startsWith(`${DISK_FORMAT}:`)).map((e) => e.key);
  let bytes = current.reduce((total, e) => total + e.size, 0);
  const removed: string[] = [];
  for (const e of [...current].sort((a, b) => a.time - b.time)) {
    if (bytes <= maxBytes) break;
    removed.push(e.key);
    bytes -= e.size;
  }
  return [...old, ...removed];
}

/** `rm.entry` with the option that deletes the index entry instead of adding a tombstone. */
const removeEntry = cacache.rm.entry as unknown as (
  cache: string,
  key: string,
  options: { removeFully: boolean },
) => Promise<unknown>;

export class CacacheStore implements DiskStore {
  constructor(
    private readonly folder: string,
    /** Read at each prune: the setting can change. */
    private readonly maxBytes: () => number = () => cacheLimitBytes(undefined),
  ) {}

  /** Rejects when the key is not kept or its content is damaged: the cache takes it as a miss. */
  async get(key: string): Promise<DiskEntry | undefined> {
    const read = await cacache.get(this.folder, key);
    return {
      data: JSON.parse(read.data.toString("utf8")) as unknown,
      metadata: (read.metadata ?? {}) as DiskMetadata,
    };
  }

  async put(key: string, data: unknown, metadata: DiskMetadata): Promise<void> {
    await cacache.put(this.folder, key, JSON.stringify(data), { metadata });
  }

  /**
   * `put`, then deletes the content the key held before. cacache keeps content by hash and frees
   * it only at `verify` (weekly prune), so a large entry written again and again (the saved copy,
   * about once a minute) would leave every old version on disk. Only for content no other key
   * shares: a read of another key holding it would become a miss.
   */
  async replace(key: string, data: unknown, metadata: DiskMetadata): Promise<void> {
    const before = await cacache.get.info(this.folder, key).catch(() => null);
    const integrity = await cacache.put(this.folder, key, JSON.stringify(data), { metadata });
    if (before?.integrity && before.integrity !== integrity)
      await cacache.rm.content(this.folder, before.integrity).catch(() => undefined);
  }

  private async list(): Promise<StoredEntry[]> {
    const listed = await cacache.ls(this.folder);
    return Object.values(listed).map((e) => ({ key: e.key, size: e.size, time: e.time }));
  }

  /** How many answers are kept and their size (for the usage report). */
  async info(): Promise<CacheInfo> {
    const entries = await this.list();
    return {
      entries: entries.length,
      bytes: entries.reduce((t, e) => t + e.size, 0),
      maxBytes: this.maxBytes(),
    };
  }

  /** Removes older formats and the oldest entries above the limit, then unreferenced content. */
  async prune(maxBytes = this.maxBytes()): Promise<void> {
    for (const key of entriesToPrune(await this.list(), maxBytes))
      await removeEntry(this.folder, key, { removeFully: true });
    await cacache.verify(this.folder);
  }

  /** Removes one entry (the saved copy on sign-out). */
  async remove(key: string): Promise<void> {
    await removeEntry(this.folder, key, { removeFully: true });
  }

  /** Removes everything (command "Clear the cache"). */
  async clear(): Promise<void> {
    await cacache.rm.all(this.folder);
  }
}
