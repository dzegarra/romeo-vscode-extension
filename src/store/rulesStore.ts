import { Emitter } from "../core/emitter";
import type { TeamPlan } from "../core/myWork/boardVisibility";
import type { OtherItem } from "../core/rules/alertInput";
import {
  readRulesSettings,
  readsNeeded,
  type RuleReadKey,
  type RulesGetter,
  type RulesLogger,
  type RulesSettings,
} from "../core/rules/settings";

// The team rules settings the other stores read (025 FR-001, FR-008, SC-003). Holds the current
// settings; the wiring calls `refresh()` on `onDidChangeConfiguration("romeo-azdo.rules")`
// (settings change recomputes from held data, no reload). A cache of reads registers with the
// rule that needs it; when that rule turns off its reads are dropped, and nothing is asked while
// it is off. Holds the reads of the work item rules (025 T004): the other side of duplicate links
// (one batch per list refresh, kept by id and revision) and the teams' areas and sprints (team
// metadata, cached by the team store). Later tasks add the PR caches (changes, labels).

export interface RulesStoreDeps {
  /** Reads `romeo-azdo.rules.<key>` (resource scope; the workspace's value wins). */
  get: RulesGetter;
  log?: RulesLogger;
  /** One batch read of the items (state, iteration, revision); unreadable ids are left out. */
  readOthers?: (org: string, ids: readonly number[]) => Promise<OtherItem[]>;
  /** The areas and sprints of every team of the connected project (team metadata, cached). */
  readPlans?: () => Promise<readonly TeamPlan[]>;
}

export class RulesStore {
  private current: RulesSettings;
  private readonly changed = new Emitter<RulesSettings>();
  private readonly caches = new Map<RuleReadKey, Set<() => void>>();

  private readonly others = new Map<number, OtherItem>();
  private plans: readonly TeamPlan[] | undefined;
  private readonly dataChanged = new Emitter<void>();

  /** Fires after every refresh that changed the settings. */
  readonly onDidChange = this.changed.event;
  /** Fires when a read of the rules changed what the store holds (the sidebar draws again). */
  readonly onDidChangeData = this.dataChanged.event;

  constructor(private readonly deps: RulesStoreDeps) {
    this.current = this.read();
    // Turning a rule off drops its reads (SC-003).
    this.registerCache("duplicates", () => this.others.clear());
    this.registerCache("notInSprintPlan", () => {
      this.plans = undefined;
    });
  }

  /** The other side of duplicate links the list does not hold, as last read. */
  get originals(): ReadonlyMap<number, OtherItem> {
    return this.others;
  }

  /** The teams' areas and sprints, once read; undefined while unread or when the rule is off. */
  get teamPlans(): readonly TeamPlan[] | undefined {
    return this.plans;
  }

  /**
   * One batch read of the items on the other side of duplicate links (025 FR-008), only while the
   * `duplicates` rule is on and there is an id to read. Kept by id and revision: the store fires
   * only when something changed. A failed read keeps what is held and says nothing (II).
   */
  async readDuplicates(org: string, ids: readonly number[]): Promise<void> {
    const wanted = [...new Set(ids)];
    if (!this.wants("duplicates") || !this.deps.readOthers || wanted.length === 0) return;
    let got: OtherItem[];
    try {
      got = await this.deps.readOthers(org, wanted);
    } catch (e) {
      this.deps.log?.(`Team rules: the duplicate originals could not be read (${String(e)})`);
      return;
    }
    // The rule was turned off while the read ran: keep nothing.
    if (!this.wants("duplicates")) return;
    let changed = false;
    for (const o of got) {
      const held = this.others.get(o.id);
      if (held?.rev === o.rev) continue;
      this.others.set(o.id, o);
      changed = true;
    }
    if (changed) this.dataChanged.fire();
  }

  /** The teams' areas and sprints (025 FR-008), only while `notInSprintPlan` is on. */
  async readTeamPlans(): Promise<void> {
    if (!this.wants("notInSprintPlan") || !this.deps.readPlans) return;
    let plans: readonly TeamPlan[];
    try {
      plans = await this.deps.readPlans();
    } catch (e) {
      this.deps.log?.(`Team rules: the team plans could not be read (${String(e)})`);
      return;
    }
    if (!this.wants("notInSprintPlan")) return;
    if (JSON.stringify(plans) === JSON.stringify(this.plans)) return;
    this.plans = plans;
    this.dataChanged.fire();
  }

  /** Another organization, project or sign-out: what was read of the old one goes. */
  clear(): void {
    this.others.clear();
    this.plans = undefined;
  }

  get settings(): RulesSettings {
    return this.current;
  }

  /** Whether the reads of `key` are wanted now: false means no request and no kept answer. */
  wants(key: RuleReadKey): boolean {
    return readsNeeded(this.current, key);
  }

  /** Registers the drop of a cache of reads; it runs whenever the rule needing them is off. */
  registerCache(key: RuleReadKey, drop: () => void): { dispose(): void } {
    const set = this.caches.get(key) ?? new Set();
    this.caches.set(key, set);
    set.add(drop);
    return { dispose: () => set.delete(drop) };
  }

  /** Call on a change of `romeo-azdo.rules`. */
  refresh(): void {
    const next = this.read();
    if (JSON.stringify(next, replacer) === JSON.stringify(this.current, replacer)) return;
    this.current = next;
    for (const [key, drops] of this.caches) {
      if (!readsNeeded(next, key)) for (const drop of drops) drop();
    }
    this.changed.fire(next);
  }

  dispose(): void {
    this.changed.dispose();
    this.dataChanged.dispose();
    this.caches.clear();
  }

  private read(): RulesSettings {
    return readRulesSettings(this.deps.get, this.deps.log);
  }
}

// RegExp has no enumerable keys: compare by source.
function replacer(_k: string, v: unknown): unknown {
  return v instanceof RegExp ? v.source : v;
}
