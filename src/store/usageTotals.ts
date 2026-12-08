import { isFailure, type RequestRecord } from "../azdo/requestLog";
import {
  isStale,
  mergeTotals,
  emptyTotals,
  parseTotals,
  prune,
  record,
  MINUTE_MS,
  type Buckets,
  type Costs,
  type UsageTotals,
} from "../core/usage/totals";

// The usage totals of 037 (FR-009, FR-011): this window's counts per minute and per hour, written
// to `usage/<org>/<window id>.json` at most once a minute and when the window stops, and added up
// with the other windows' files by the report. Counts, costs and feature names only. When the
// shared folder cannot be used the report shows this window alone (`shared` is false).

export interface UsageFiles {
  /** Atomic write (a temp file renamed over the old one); rejects on failure. */
  writeJson(path: string, value: unknown): Promise<void>;
  readFile(path: string): Promise<string>;
  /** Files under the folder at any depth (empty when it is not there). */
  listFiles(path: string): Promise<string[]>;
  rm(path: string): Promise<void>;
}

export interface UsageDeps {
  files: UsageFiles;
  /** The folder holding `<org>/<window id>.json`. */
  dir: string;
  window: string;
  now?: () => number;
  /** The organization the requests being made belong to (the ready connection's). */
  orgOf: () => string | undefined;
}

export interface UsageSnapshot {
  /** This window's and the other windows' totals of the organization, added up. */
  minutes: Buckets;
  hours: Buckets;
  /** Total cost per minute, last 7 days, added up across windows. */
  costs: Costs;
  /** How many windows' files were added up (this one included). */
  windows: number;
  /** False when the shared folder could not be used: only this window is counted. */
  shared: boolean;
}

const segment = (s: string) => encodeURIComponent(s.toLowerCase()).replace(/\./g, "%2E");

export class UsageTotalsStore {
  private readonly now: () => number;
  private readonly own = new Map<string, UsageTotals>();
  private readonly dirty = new Set<string>();
  private lastWrite = Number.NEGATIVE_INFINITY;
  private usable = true;

  constructor(private readonly deps: UsageDeps) {
    this.now = deps.now ?? Date.now;
  }

  /** The shared folder worked the last time it was used. */
  get shared(): boolean {
    return this.usable;
  }

  /** A request the gateway sent, or an answer a cache gave instead (feeds from `RequestLog.onRecord`). */
  note(r: RequestRecord): void {
    const org = this.deps.orgOf();
    if (!org) return;
    const key = org.toLowerCase();
    let totals = this.own.get(key);
    if (!totals) {
      totals = emptyTotals(org, this.deps.window, this.now());
      this.own.set(key, totals);
    }
    record(
      totals,
      r.time,
      r.feature,
      r.fromCache ? { saved: 1 } : { sent: 1, failed: isFailure(r) ? 1 : 0, cost: r.cost ?? 0 },
    );
    this.dirty.add(key);
    void this.tick();
  }

  /** Writes when something changed and the last write is a minute old (call it from a timer too). */
  async tick(): Promise<void> {
    if (this.dirty.size === 0 || this.now() - this.lastWrite < MINUTE_MS) return;
    await this.flush();
  }

  /** Writes now (on deactivate) and removes the files untouched for 7 days. Never rejects. */
  async flush(): Promise<void> {
    const at = this.now();
    this.lastWrite = at;
    const keys = [...this.dirty];
    this.dirty.clear();
    for (const key of keys) {
      const totals = this.own.get(key);
      if (!totals) continue;
      const pruned = prune({ ...totals, writtenAt: at }, at);
      this.own.set(key, pruned);
      try {
        await this.deps.files.writeJson(this.pathOf(pruned.org, this.deps.window), pruned);
        this.usable = true;
      } catch {
        this.usable = false;
        this.dirty.add(key); // try again at the next tick
      }
    }
    await this.removeOld().catch(() => undefined);
  }

  /** Every window's totals of the organization; this window's from memory. */
  async read(org: string): Promise<UsageSnapshot> {
    const at = this.now();
    const mine = this.own.get(org.toLowerCase());
    const list: UsageTotals[] = mine ? [prune(mine, at)] : [];
    let shared = this.usable;
    try {
      const files = await this.deps.files.listFiles(`${this.deps.dir}/${segment(org)}`);
      for (const file of files) {
        if (!file.endsWith(".json") || file.endsWith(`/${this.deps.window}.json`)) continue;
        const other = await this.readFile(file);
        if (!other || other.org.toLowerCase() !== org.toLowerCase() || isStale(other, at)) continue;
        if (other.window === this.deps.window) continue;
        list.push(prune(other, at));
      }
    } catch {
      shared = false;
    }
    return { ...mergeTotals(list), windows: list.length, shared };
  }

  /** "Clear the cache" (FR-011): the files of every window, and this window's memory. */
  async clear(): Promise<void> {
    this.own.clear();
    this.dirty.clear();
    const files = await this.deps.files.listFiles(this.deps.dir).catch(() => []);
    await Promise.all(files.map((f) => this.deps.files.rm(f).catch(() => undefined)));
  }

  private pathOf(org: string, window: string): string {
    return `${this.deps.dir}/${segment(org)}/${window}.json`;
  }

  private async readFile(file: string): Promise<UsageTotals | undefined> {
    try {
      return parseTotals(JSON.parse(await this.deps.files.readFile(file)));
    } catch {
      return undefined;
    }
  }

  private async removeOld(): Promise<void> {
    const at = this.now();
    for (const file of await this.deps.files.listFiles(this.deps.dir)) {
      if (!file.endsWith(".json")) continue;
      const t = await this.readFile(file);
      // A file that is not totals (corrupt, another format) is not ours to judge: left alone.
      if (t && isStale(t, at)) await this.deps.files.rm(file).catch(() => undefined);
    }
  }
}
