import type { Release } from "./dirLock";
import { isFresh, type SharedRecord, type SharedRecords } from "./sharedRecord";

// One fetch per interval for all the windows of a project (006 FR-014, FR-015, FR-017).
// Each window keeps its own `RefreshSchedule`; when a cycle comes, its `run` goes through here:
//
// - a record written less than one interval ago → use it, send nothing;
// - stale → take the lock, look again (another window may have just written), fetch, write, unlock;
// - lock held → another window is fetching: wait for its record, and fetch alone if none comes;
// - no usable folder or lock → fetch alone, as if this were the only window. Never an error.
//
// Refresh (`force`) ignores the record's age. No window is a leader; none needs another open.

export interface FetchedAnswer<T> {
  answer: T;
  asOf?: string;
}

export interface SharedAnswer<T> extends FetchedAnswer<T> {
  /** "record": another window's answer (no request sent); "fetched": this window's. */
  source: "record" | "fetched";
  writtenAt: number;
}

export interface SharedFetchDeps {
  records: Pick<SharedRecords, "read" | "write">;
  /** The release, `undefined` when another window holds it; rejects when no lock can be had. */
  lock(org: string, project: string, kind: string): Promise<Release | undefined>;
  now(): number;
  sleep(ms: number): Promise<void>;
  /** How long to wait for a window that holds the lock (default 15 s). */
  waitMs?: number;
  /** How often to look for its record meanwhile (default 500 ms). */
  pollMs?: number;
}

export interface SharedFetchRequest<T> {
  org: string;
  project: string;
  kind: string;
  /** The cycle's interval: a record younger than this is fresh. */
  intervalMs: number;
  /** Refresh: fetch whatever the record's age. */
  force?: boolean;
  valid?: (answer: unknown) => answer is T;
  fetch(): Promise<FetchedAnswer<T>>;
}

export class SharedFetch {
  constructor(private readonly d: SharedFetchDeps) {}

  async run<T>(req: SharedFetchRequest<T>): Promise<SharedAnswer<T>> {
    if (!req.force) {
      const fresh = await this.fresh(req);
      if (fresh) return fresh;
    }
    let release: Release | undefined;
    try {
      release = await this.d.lock(req.org, req.project, req.kind);
    } catch {
      return this.fetchAndWrite(req); // no lock can be had: alone
    }
    if (release) {
      try {
        if (!req.force) {
          const fresh = await this.fresh(req); // written between our look and our lock
          if (fresh) return fresh;
        }
        return await this.fetchAndWrite(req);
      } finally {
        await release();
      }
    }
    // Another window is fetching. Refresh does not wait: its answer may be a lighter cycle.
    if (!req.force) {
      const waitMs = this.d.waitMs ?? 15_000;
      const pollMs = this.d.pollMs ?? 500;
      for (let waited = 0; waited < waitMs; waited += pollMs) {
        await this.d.sleep(pollMs);
        const fresh = await this.fresh(req);
        if (fresh) return fresh;
      }
    }
    return this.fetchAndWrite(req);
  }

  private async fresh<T>(req: SharedFetchRequest<T>): Promise<SharedAnswer<T> | undefined> {
    const r: SharedRecord<T> | undefined = await this.d.records
      .read(req.org, req.project, req.kind, req.valid)
      .catch(() => undefined);
    if (!r || !isFresh(r, req.intervalMs, this.d.now())) return undefined;
    return {
      answer: r.answer,
      ...(r.asOf !== undefined ? { asOf: r.asOf } : {}),
      source: "record",
      writtenAt: r.writtenAt,
    };
  }

  /** A fetch error is the caller's (it keeps the last data, 006 T014); a write error is ignored. */
  private async fetchAndWrite<T>(req: SharedFetchRequest<T>): Promise<SharedAnswer<T>> {
    const got = await req.fetch();
    const writtenAt = this.d.now();
    await this.d.records
      .write<T>({
        org: req.org,
        project: req.project,
        kind: req.kind,
        writtenAt,
        answer: got.answer,
        ...(got.asOf !== undefined ? { asOf: got.asOf } : {}),
      })
      .catch(() => undefined);
    return { ...got, source: "fetched", writtenAt };
  }
}
