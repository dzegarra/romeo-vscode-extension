import { diskKey, type DiskCache } from "../azdo/diskCache";
import { Emitter } from "../core/emitter";
import { globMatches, globScope } from "../core/rules/requiredChanges";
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
  /** The paths changed by a PR, base to head (last iteration, `$compareTo=0`). */
  readChangedPaths?: (org: string, repoId: string, prId: number) => Promise<string[]>;
  /** The files of a repository under a folder (`pathExists`), on the default branch. */
  readRepoFiles?: (org: string, repoId: string, scopePath: string) => Promise<string[]>;
  /** Disk cache of the changes by head commit (a head commit's changes never change). */
  disk?: Pick<DiskCache, "readThrough">;
  now?: () => number;
}

/** What the store needs to know of a PR to read its required changes. */
export interface RequiredChangesPr {
  org: string;
  project: string;
  repoId: string;
  prId: number;
  /** The head (last merge source) commit: the cache key. */
  head: string;
}

/** A failed read is asked again after this long, not at every poll. */
export const READ_RETRY_MS = 10 * 60 * 1000;

export class RulesStore {
  private current: RulesSettings;
  private readonly changed = new Emitter<RulesSettings>();
  private readonly caches = new Map<RuleReadKey, Set<() => void>>();

  private readonly others = new Map<number, OtherItem>();
  private plans: readonly TeamPlan[] | undefined;
  private readonly dataChanged = new Emitter<void>();
  private readonly changes = new Map<string, { head: string; paths: string[] }>();
  private readonly repoMatches = new Map<string, boolean>();
  private readonly failedAt = new Map<string, number>();
  /** Reads of the required-changes rule on their way: a second ask for the same one is not sent (once per repository and pattern). */
  private readonly reading = new Set<string>();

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
    this.registerCache("requiredChanges", () => {
      this.changes.clear();
      this.repoMatches.clear();
      this.failedAt.clear();
    });
  }

  /** The paths a PR changed at that head commit; undefined while unread (silent, II). */
  changedPathsOf(repoId: string, prId: number, head: string): readonly string[] | undefined {
    const c = this.changes.get(`${repoId}/${prId}`);
    return c?.head === head ? c.paths : undefined;
  }

  /** Whether the repository has a file matching `paths`; undefined while unread. */
  repoHasMatch(repoId: string, paths: string): boolean | undefined {
    return this.repoMatches.get(`${repoId}\0${paths}`);
  }

  /**
   * The reads of the required-changes rule for one active published PR (025 story 4): its changed
   * paths once per head commit (memory, then disk), and per entry whether the repository has a file
   * matching `paths`, once per repository and pattern. Nothing is asked with no entry configured.
   * A failed read is retried after 10 minutes; what is held stays and nothing is said (II).
   */
  async readRequiredChanges(pr: RequiredChangesPr): Promise<void> {
    const entries = this.current.pullRequests.requiredChanges;
    if (!this.wants("requiredChanges") || entries.length === 0) return;
    const now = (this.deps.now ?? Date.now)();
    const retryable = (key: string) => {
      const at = this.failedAt.get(key);
      return at === undefined || now - at >= READ_RETRY_MS;
    };
    let changed = false;
    const fail = (key: string, what: string, e: unknown) => {
      this.failedAt.set(key, now);
      this.deps.log?.(`Team rules: ${what} could not be read (${String(e)})`);
    };

    const prKey = `${pr.repoId}/${pr.prId}`;
    if (
      this.changes.get(prKey)?.head !== pr.head &&
      retryable(`c:${prKey}:${pr.head}`) &&
      !this.reading.has(`c:${prKey}:${pr.head}`)
    ) {
      const { readChangedPaths, disk } = this.deps;
      if (readChangedPaths) {
        const failKey = `c:${prKey}:${pr.head}`;
        this.reading.add(failKey);
        try {
          const read = () => readChangedPaths(pr.org, pr.repoId, pr.prId);
          const paths = disk
            ? await disk.readThrough<string[]>({
                key: diskKey(pr.org, pr.project, "prchanges", prKey),
                accept: (m) => m["head"] === pr.head,
                read,
                keep: () => ({ head: pr.head }),
              })
            : await read();
          if (this.wants("requiredChanges")) {
            this.changes.set(prKey, { head: pr.head, paths });
            this.failedAt.delete(failKey);
            changed = true;
          }
        } catch (e) {
          fail(failKey, `the changes of pull request ${pr.prId}`, e);
        } finally {
          this.reading.delete(failKey);
        }
      }
    }

    const { readRepoFiles } = this.deps;
    if (readRepoFiles) {
      for (const rc of entries) {
        const key = `${pr.repoId}\0${rc.paths}`;
        if (this.repoMatches.has(key) || !retryable(`r:${key}`) || this.reading.has(`r:${key}`))
          continue;
        this.reading.add(`r:${key}`);
        try {
          const files = await readRepoFiles(pr.org, pr.repoId, globScope(rc.paths));
          if (!this.wants("requiredChanges")) return;
          this.repoMatches.set(
            key,
            files.some((f) => globMatches(rc.paths, f)),
          );
          this.failedAt.delete(`r:${key}`);
          changed = true;
        } catch (e) {
          fail(`r:${key}`, `the files of the repository for "${rc.paths}"`, e);
        } finally {
          this.reading.delete(`r:${key}`);
        }
      }
    }
    if (changed) this.dataChanged.fire();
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
    this.changes.clear();
    this.repoMatches.clear();
    this.failedAt.clear();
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
