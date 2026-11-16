// A lock between the windows of one machine (006 FR-015): a directory made with `mkdir`, which
// only one process can create. The holder touches it while it works; a lock not touched for
// `staleMs` belongs to a window that closed or crashed, and is taken over.
//
// Hand-written because `proper-lockfile` has had no release since 2021 (006 T021). What it can
// get wrong is narrow: two windows that find the same stale lock at the same moment may both
// take it, and both fetch once. That costs one request, never data.

export interface LockFs {
  /** Creates the directory; rejects with code `EEXIST` when it is there. Not recursive. */
  mkdir(path: string): Promise<void>;
  /** Rejects with code `ENOENT` when it is not there. */
  stat(path: string): Promise<{ mtimeMs: number }>;
  /** Removes the directory; resolves when it is not there. */
  rm(path: string): Promise<void>;
  /** Sets the modification time (epoch ms). */
  touch(path: string, ms: number): Promise<void>;
}

export interface LockOptions {
  fs: LockFs;
  now(): number;
  /** A lock not touched for this long is stale (default 30 s). */
  staleMs?: number;
}

export type Release = () => Promise<void>;

const code = (e: unknown): unknown =>
  typeof e === "object" && e !== null ? (e as { code?: unknown }).code : undefined;

/**
 * Takes the lock. Resolves to its release, or to `undefined` when another window holds it.
 * Rejects when the folder cannot be used at all (missing, read-only): the caller then works alone.
 */
export async function tryLock(path: string, o: LockOptions): Promise<Release | undefined> {
  const staleMs = o.staleMs ?? 30_000;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await o.fs.mkdir(path);
      return held(path, o, staleMs);
    } catch (e) {
      if (code(e) !== "EEXIST") throw e;
    }
    if (attempt > 0) return undefined;
    let mtimeMs: number;
    try {
      mtimeMs = (await o.fs.stat(path)).mtimeMs;
    } catch (e) {
      if (code(e) === "ENOENT") continue; // released meanwhile: try again
      throw e;
    }
    if (o.now() - mtimeMs < staleMs) return undefined;
    await o.fs.rm(path); // stale: a window that closed or crashed
  }
  return undefined;
}

function held(path: string, o: LockOptions, staleMs: number): Release {
  // Touched three times per stale period, so a slow fetch (a throttled wait) keeps its lock.
  const timer = setInterval(() => {
    void o.fs.touch(path, o.now()).catch(() => undefined);
  }, staleMs / 3);
  let released = false;
  return async () => {
    if (released) return;
    released = true;
    clearInterval(timer);
    await o.fs.rm(path).catch(() => undefined);
  };
}
