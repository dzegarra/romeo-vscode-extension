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
}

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

export type TimelineChange = { kind: "iterations" } | { kind: "history"; id: number };

export class TimelineStore {
  private readonly changed = new Emitter<TimelineChange>();
  readonly onDidChange = this.changed.event;
  private readonly histories = new Map<string, History>();
  private readonly queue: { key: string; item: HistoryItem }[] = [];
  private inFlight = 0;
  private visible = false;
  private known: TimelineIteration[] | undefined;
  private generation = 0;

  constructor(private readonly deps: TimelineDeps) {}

  /** The iterations with the chosen ones ticked; none chosen (or none still existing): the current ones. */
  async choices(): Promise<IterationChoice[]> {
    this.known ??= await withFeature(FEATURE, () => this.deps.iterations());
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
      this.queue.push({ key, item });
    }
    this.pump();
  }

  /** Forgets what is held in memory (the disk keeps the final answers); the caller asks again. */
  refresh(): void {
    this.generation++;
    this.queue.length = 0;
    this.histories.clear();
    this.known = undefined;
    this.changed.fire({ kind: "iterations" });
  }

  private pump(): void {
    while (this.visible && this.inFlight < HISTORIES_IN_FLIGHT && this.queue.length > 0) {
      const next = this.queue.shift();
      if (next) void this.read(next.item);
    }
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
