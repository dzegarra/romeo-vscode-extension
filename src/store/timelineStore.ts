import { diskKey, type DiskCache } from "../azdo/diskCache";
import { withFeature } from "../azdo/feature";
import { Emitter } from "../core/emitter";
import type { IterationChoice } from "../core/timeline/types";
import type { Connection } from "./connectionStore";

// The Sprint timeline's data (014, plan "Decisions"): the iterations the user chose (kept in
// `workspaceState`; by default the current sprint of each followed team) and the state history of
// each item (`workItemUpdates` of 012, kept on disk by item and revision, so a reopened tab or a
// restart reads nothing again). At most 6 history reads run at once, and none starts while the
// panel is hidden: what was asked waits and starts when it shows. Refresh forgets the memory only.

const FEATURE = "sprintTimeline";
export const CHOSEN_KEY = "ado.timeline.iterations";
export const HISTORIES_IN_FLIGHT = 6;

/** An iteration of a followed team (003), before the user's choice is applied. */
export type TimelineIteration = Omit<IterationChoice, "chosen">;

/** The part of `vscode.Memento` the store uses. */
export interface Storage {
  get<T>(key: string): T | undefined;
  update(key: string, value: unknown): PromiseLike<void> | void;
}

export interface TimelineDeps {
  /** The ready connection; undefined: signed out. */
  connection: () => Connection | undefined;
  /** Every iteration of the followed teams (003), current ones flagged. */
  iterations: () => Promise<TimelineIteration[]>;
  /** `workspaceState`. */
  storage: Storage;
  /** API-WI-6, every page: `workItemUpdates` of the gateway. */
  updates: (org: string, project: string, id: number) => Promise<readonly unknown[]>;
  disk?: Pick<DiskCache, "readThrough">;
  /** The reads of a pull request's history (API-PR-4, API-PR-5, API-BLD-2, API-PR-16). */
  pr?: PrReads;
}

export interface PrReads {
  threads: (org: string, repoId: string, prId: number) => Promise<readonly unknown[]>;
  iterations: (org: string, repoId: string, prId: number) => Promise<readonly unknown[]>;
  builds: (org: string, project: string, prId: number) => Promise<readonly unknown[]>;
  commits: (org: string, repoId: string, prId: number) => Promise<readonly unknown[]>;
}

/**
 * A pull request whose history is asked. `fp` is the last commit + votes + draft (014 plan): the
 * history is read again when it changes. A closed PR has no more changes: once per session.
 */
export interface PrRef {
  /** `<repoId lower-cased>/<id>`. */
  key: string;
  repoId: string;
  id: number;
  project: string;
  fp: string;
  closed: boolean;
}

export type PrHistory =
  | { state: "loading" }
  | {
      state: "ready";
      fp: string;
      threads: readonly unknown[];
      iterations: readonly unknown[];
      builds: readonly unknown[];
    }
  | { state: "error"; message: string };

export type PrCommits =
  | { state: "loading" }
  | { state: "ready"; fp: string; commits: readonly unknown[] }
  | { state: "error"; message: string };

/** The item whose history is asked: the id, the revision it was read at and its project. */
export interface HistoryItem {
  id: number;
  rev: number;
  project: string;
}

export type History =
  | { state: "loading" }
  | { state: "ready"; rev: number; updates: readonly unknown[] }
  | { state: "error"; message: string };

/** `history`: an item's (`id`) or a pull request's (its id) history or commits arrived. */
export type TimelineChange = { kind: "iterations" } | { kind: "history"; id: number };

export class TimelineStore {
  private readonly changed = new Emitter<TimelineChange>();
  readonly onDidChange = this.changed.event;
  private readonly histories = new Map<string, History>();
  private readonly prHistories = new Map<string, PrHistory>();
  private readonly prCommits = new Map<string, PrCommits>();
  private readonly queue: (() => Promise<void>)[] = [];
  private inFlight = 0;
  private visible = false;
  private known: TimelineIteration[] | undefined;
  /** The `org/project` the iterations above belong to: another project reads them again. */
  private knownFor = "";
  private generation = 0;

  constructor(private readonly deps: TimelineDeps) {}

  /** The iterations with the chosen ones ticked; none chosen (or none still existing): the current ones. */
  async choices(): Promise<IterationChoice[]> {
    const c = this.deps.connection();
    const at = c ? `${c.org}/${c.project}` : "";
    if (at !== this.knownFor) this.known = undefined;
    if (!this.known) {
      const known = await withFeature(FEATURE, () => this.deps.iterations());
      this.known = known;
      this.knownFor = at;
    }
    const saved = this.deps.storage.get<string[]>(CHOSEN_KEY);
    const wanted = new Set(saved?.filter((id) => this.known?.some((i) => i.id === id)));
    const byChoice = wanted.size > 0;
    return this.known.map((i) => ({ ...i, chosen: byChoice ? wanted.has(i.id) : i.current }));
  }

  /** Saves the choice; an empty list goes back to the current sprints. */
  async chooseIterations(ids: readonly string[]): Promise<void> {
    await this.deps.storage.update(CHOSEN_KEY, ids.length > 0 ? [...ids] : undefined);
    this.changed.fire({ kind: "iterations" });
  }

  /** Whether the panel shows: reads start only then. */
  setVisible(visible: boolean): void {
    this.visible = visible;
    if (visible) this.pump();
  }

  /** The history held for an item, if asked. */
  history(id: number): History | undefined {
    return this.histories.get(String(id));
  }

  /** How many histories are being read or wait to be (the footer's text). */
  get loading(): number {
    return this.queue.length + this.inFlight;
  }

  /** Asks the histories of these items; those already held at the same revision are not read again. */
  request(items: readonly HistoryItem[]): void {
    for (const item of items) {
      const key = String(item.id);
      const held = this.histories.get(key);
      if (held?.state === "loading") continue;
      if (held?.state === "ready" && held.rev === item.rev) continue;
      this.histories.set(key, { state: "loading" });
      this.queue.push(() => this.read(item));
    }
    this.pump();
  }

  /** The history held for a pull request, if asked. */
  prHistory(key: string): PrHistory | undefined {
    return this.prHistories.get(key);
  }

  /** The commits held for a pull request (asked on hover), if asked. */
  commits(key: string): PrCommits | undefined {
    return this.prCommits.get(key);
  }

  /** Asks threads, iterations and builds of these PRs, each once per fingerprint (closed: per session). */
  requestPrs(refs: readonly PrRef[]): void {
    for (const ref of refs) {
      const held = this.prHistories.get(ref.key);
      if (held?.state === "loading") continue;
      if (held?.state === "ready" && (ref.closed || held.fp === ref.fp)) continue;
      this.prHistories.set(ref.key, { state: "loading" });
      this.queue.push(() => this.readPr(ref));
    }
    this.pump();
  }

  /** Asks the commits of a PR (hover): once per fingerprint; a closed PR once per session. */
  requestCommits(ref: PrRef): void {
    const held = this.prCommits.get(ref.key);
    if (held?.state === "loading") return;
    if (held?.state === "ready" && (ref.closed || held.fp === ref.fp)) return;
    this.prCommits.set(ref.key, { state: "loading" });
    this.queue.push(() => this.readCommits(ref));
    this.pump();
  }

  /** Forgets what is held in memory (the disk keeps the final answers); the caller asks again. */
  refresh(): void {
    this.generation++;
    this.queue.length = 0;
    this.histories.clear();
    this.prHistories.clear();
    this.prCommits.clear();
    this.known = undefined;
    this.changed.fire({ kind: "iterations" });
  }

  private pump(): void {
    while (this.visible && this.inFlight < HISTORIES_IN_FLIGHT && this.queue.length > 0) {
      const next = this.queue.shift();
      if (next) void next();
    }
  }

  private async readPr(ref: PrRef): Promise<void> {
    const generation = this.generation;
    this.inFlight++;
    let result: PrHistory;
    try {
      result = { ...(await this.loadPr(ref)), state: "ready", fp: ref.fp };
    } catch (e) {
      result = { state: "error", message: e instanceof Error ? e.message : String(e) };
    }
    this.inFlight--;
    if (generation === this.generation) {
      this.prHistories.set(ref.key, result);
      this.changed.fire({ kind: "history", id: ref.id });
    }
    this.pump();
  }

  private async readCommits(ref: PrRef): Promise<void> {
    const generation = this.generation;
    this.inFlight++;
    let result: PrCommits;
    try {
      const { org, reads } = this.prContext();
      const commits = await withFeature(FEATURE, () => reads.commits(org, ref.repoId, ref.id));
      result = { state: "ready", fp: ref.fp, commits };
    } catch (e) {
      result = { state: "error", message: e instanceof Error ? e.message : String(e) };
    }
    this.inFlight--;
    if (generation === this.generation) {
      this.prCommits.set(ref.key, result);
      this.changed.fire({ kind: "history", id: ref.id });
    }
    this.pump();
  }

  private prContext(): { org: string; reads: PrReads } {
    const org = this.deps.connection()?.org;
    if (!org) throw new Error("Not signed in");
    if (!this.deps.pr) throw new Error("Pull request reads are not available");
    return { org, reads: this.deps.pr };
  }

  private async loadPr(
    ref: PrRef,
  ): Promise<{
    threads: readonly unknown[];
    iterations: readonly unknown[];
    builds: readonly unknown[];
  }> {
    const { org, reads } = this.prContext();
    type Body = {
      threads: readonly unknown[];
      iterations: readonly unknown[];
      builds: readonly unknown[];
    };
    const read = (): Promise<Body> =>
      withFeature(FEATURE, async () => {
        const [threads, iterations, builds] = await Promise.all([
          reads.threads(org, ref.repoId, ref.id),
          reads.iterations(org, ref.repoId, ref.id),
          reads.builds(org, ref.project, ref.id),
        ]);
        return { threads, iterations, builds };
      });
    const disk = this.deps.disk;
    if (!disk) return read();
    // One entry per PR; a newer fingerprint replaces it. A closed PR is final.
    const fp = ref.closed ? "closed" : ref.fp;
    return disk.readThrough<Body>({
      key: diskKey(org, ref.project, "timelinePr", ref.key),
      accept: (m) => m["fp"] === fp,
      read,
      keep: () => ({ fp }),
    });
  }

  private async read(item: HistoryItem): Promise<void> {
    const generation = this.generation;
    this.inFlight++;
    let result: History;
    try {
      result = { state: "ready", rev: item.rev, updates: await this.load(item) };
    } catch (e) {
      result = { state: "error", message: e instanceof Error ? e.message : String(e) };
    }
    this.inFlight--;
    if (generation === this.generation) {
      this.histories.set(String(item.id), result);
      this.changed.fire({ kind: "history", id: item.id });
    }
    this.pump();
  }

  private async load(item: HistoryItem): Promise<readonly unknown[]> {
    const org = this.deps.connection()?.org;
    if (!org) throw new Error("Not signed in");
    const read = () => withFeature(FEATURE, () => this.deps.updates(org, item.project, item.id));
    const disk = this.deps.disk;
    if (!disk) return read();
    // The same key and revision test as the details panel's activity (012): both share the entry.
    return disk.readThrough<readonly unknown[]>({
      key: diskKey(org, item.project, "updates", item.id),
      accept: (m) => m["rev"] === item.rev,
      read,
      keep: () => ({ rev: item.rev }),
    });
  }
}
