import { diskKey, type DiskStore } from "../../azdo/diskCache";
import { isUsable, mergeCopies, toSave, type SavedCopy } from "../../core/data/saved";
import type { DataLayer } from "./dataLayer";

// The saved copy on disk (036/FR-014, FR-015, FR-017): one entry per organization and project,
// written at most once a minute after a change and on deactivate (read, merge with the other
// window's entry, write), loaded at start through the collections' own sync path. Only synced
// rows are saved, never an optimistic overlay. A copy that cannot be read is a miss.

export const SAVE_EVERY_MS = 60_000;
const SETTLE_MS = 1000;

export interface Watermarks {
  asOf?: string;
  linksAsOf?: string;
}

export type SavedStore = DiskStore & {
  remove?(key: string): Promise<void>;
  /** A put that also deletes the key's previous content (CacacheStore): each save is a new blob. */
  replace?: DiskStore["put"];
};

export interface SavedCopyDeps {
  store: () => SavedStore | undefined;
  layer: (org: string) => DataLayer;
  /** The change feed's marks of a project, saved with the copy. */
  marks?: (org: string, project: string) => Watermarks;
  /** The request log, for the step line of a load (037/FR-013). */
  log?: { step(text: () => string, time?: number): void };
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (t: unknown) => void;
}

interface Active {
  org: string;
  projects: Map<string, string>; // lower case → name
  unsubscribe: (() => void)[];
}

export class SavedCopyStore {
  private readonly active = new Map<string, Active>(); // org (lower case)
  private readonly dirty = new Set<string>(); // org (lower case)
  private timer: unknown;
  private lastSaved = -Infinity;
  private chain: Promise<void> = Promise.resolve();
  private readonly now: () => number;

  constructor(private readonly deps: SavedCopyDeps) {
    this.now = deps.now ?? Date.now;
  }

  /**
   * Fills the collections of the organization from the copies of these projects and returns the
   * saved watermarks per project (key: lower case name), for the change feed to start from.
   * Another organization's copy is no longer watched.
   */
  async load(org: string, projects: readonly string[]): Promise<Map<string, Watermarks>> {
    const out = new Map<string, Watermarks>();
    const orgKey = org.toLowerCase();
    for (const [k, a] of this.active) {
      if (k !== orgKey) {
        a.unsubscribe.forEach((u) => u());
        this.active.delete(k);
        this.dirty.delete(k);
      }
    }
    const store = this.deps.store();
    const c = this.deps.layer(org).collections;
    const state = this.track(org);
    for (const project of projects) {
      state.projects.set(project.toLowerCase(), project);
      const entry = await store?.get(diskKey(org, project, "copy", 0)).catch(() => undefined);
      const copy = entry?.data;
      if (!isUsable(copy, { org, project, now: this.now() })) continue;
      this.deps.log?.step(
        () =>
          `saved copy loaded: ${copy.items.length} items, ${Math.max(0, Math.round((this.now() - copy.savedAt) / 60_000))} min old`,
        this.now(),
      );
      c.restoreRows(copy.items);
      c.applyLinks(copy.links.filter((l) => !c.links.has(l.key)));
      c.applyQueries(copy.queries.filter((q) => !c.queries.has(q.key)));
      out.set(project.toLowerCase(), {
        ...(copy.asOf ? { asOf: copy.asOf } : {}),
        ...(copy.linksAsOf ? { linksAsOf: copy.linksAsOf } : {}),
      });
    }
    this.watch(org, state);
    return out;
  }

  /** Writes what is dirty now (deactivate). */
  async flush(): Promise<void> {
    this.cancelTimer();
    const orgs = [...this.dirty];
    this.dirty.clear();
    const run = this.chain.then(() => this.saveOrgs(orgs));
    this.chain = run.catch(() => undefined);
    await run;
  }

  /** Sign-out, change of account, "Clear the cache": pending saves are dropped, entries deleted. */
  async clear(): Promise<void> {
    this.cancelTimer();
    this.dirty.clear();
    const store = this.deps.store();
    const jobs: Promise<unknown>[] = [];
    for (const [orgKey, a] of this.active) {
      for (const project of a.projects.values()) {
        jobs.push(
          Promise.resolve(store?.remove?.(diskKey(orgKey, project, "copy", 0))).catch(
            () => undefined,
          ),
        );
      }
    }
    await Promise.all(jobs);
  }

  dispose(): void {
    this.cancelTimer();
    for (const a of this.active.values()) a.unsubscribe.forEach((u) => u());
    this.active.clear();
  }

  private track(org: string): Active {
    const k = org.toLowerCase();
    let a = this.active.get(k);
    if (!a) {
      a = { org, projects: new Map(), unsubscribe: [] };
      this.active.set(k, a);
    }
    return a;
  }

  private watch(org: string, state: Active): void {
    if (state.unsubscribe.length > 0) return;
    const c = this.deps.layer(org).collections;
    const orgKey = org.toLowerCase();
    const onChange = (project?: string) => {
      if (project) state.projects.set(project.toLowerCase(), project);
      this.dirty.add(orgKey);
      this.schedule();
    };
    const subs = [
      c.workItems.subscribeChanges((changes) => changes.forEach((x) => onChange(x.value.project))),
      c.queries.subscribeChanges((changes) => changes.forEach((x) => onChange(x.value.project))),
      c.links.subscribeChanges(() => onChange()),
    ];
    for (const sub of subs) state.unsubscribe.push(() => sub.unsubscribe());
  }

  private schedule(): void {
    if (this.timer !== undefined) return;
    const delay = Math.max(SETTLE_MS, this.lastSaved + SAVE_EVERY_MS - this.now());
    const set = this.deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.timer = set(() => {
      this.timer = undefined;
      void this.flush();
    }, delay);
    (this.timer as { unref?: () => void } | undefined)?.unref?.();
  }

  private cancelTimer(): void {
    if (this.timer === undefined) return;
    (this.deps.clearTimer ?? ((t) => clearTimeout(t as NodeJS.Timeout)))(this.timer);
    this.timer = undefined;
  }

  private async saveOrgs(orgKeys: readonly string[]): Promise<void> {
    const store = this.deps.store();
    if (!store) return;
    for (const orgKey of orgKeys) {
      const a = this.active.get(orgKey);
      if (!a) continue;
      const layer = this.deps.layer(a.org);
      for (const project of a.projects.values()) {
        await this.saveProject(store, layer, project).catch(() => undefined);
      }
    }
    this.lastSaved = this.now();
  }

  private async saveProject(store: SavedStore, layer: DataLayer, project: string): Promise<void> {
    const org = layer.org;
    const c = layer.collections;
    // `syncedData` holds the answers as they came; `values()` would include optimistic changes.
    const mine = toSave({
      org,
      project,
      now: this.now(),
      items: c.workItems._state.syncedData.values(),
      links: c.links._state.syncedData.values(),
      queries: c.queries._state.syncedData.values(),
      ...this.deps.marks?.(org, project),
    });
    if (mine.items.length === 0 && mine.queries.length === 0) return;
    const key = diskKey(org, project, "copy", 0);
    const entry = await store.get(key).catch(() => undefined);
    const onDisk = isUsable(entry?.data, { org, project, now: this.now() })
      ? (entry!.data as SavedCopy)
      : undefined;
    const write = store.replace?.bind(store) ?? store.put.bind(store);
    await write(key, mergeCopies(onDisk, mine), { savedAt: mine.savedAt });
  }
}
