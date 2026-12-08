import type { WiqlAnswer } from "../../azdo/endpoints/wiql";
import type { ChangedLink } from "../../azdo/endpoints/wit";
import { applyReported } from "../../core/data/links";
import { Emitter } from "../../core/emitter";
import {
  feedOverflowed,
  feedWiql,
  idsToReread,
  nextWatermark,
  queriesToRerun,
} from "../../core/data/changeFeed";
import type { SharedFetch } from "../../core/freshness/sharedFetch";
import type { SharedRecord } from "../../core/freshness/sharedRecord";
import { workItemKey } from "./collections";
import type { Reader } from "./reader";

// The change feed (036/FR-009, FR-011): one "changed since" query per project and cycle replaces
// the polls of each store. The held rows it finds changed are read again; the held queries of a
// project that changed are re-run by their owners (a new item may join, an old one may leave).
// The query goes through the shared fetch, so two windows cost one request per cycle.

/** The kind of the shared record of the feed (006/FR-014). */
export const FEED_KIND = "change-feed";
const DUE_AT = 0.9;
const FEATURE = "change feed";

/** What one window's feed query found, as the shared record holds it. */
export interface FeedAnswer {
  /** The watermark the query started from: another window may use the record only from a later mark. */
  since: string;
  ids: number[];
  overflow: boolean;
}

const isFeedAnswer = (v: unknown): v is FeedAnswer =>
  typeof v === "object" &&
  v !== null &&
  typeof (v as FeedAnswer).since === "string" &&
  typeof (v as FeedAnswer).overflow === "boolean" &&
  Array.isArray((v as FeedAnswer).ids);

export interface FeedDeps {
  query: (
    org: string,
    project: string,
    wiql: string,
    options: { timePrecision: true },
  ) => Promise<WiqlAnswer>;
  shared?: {
    fetch: Pick<SharedFetch, "run">;
    intervals: () => { fastMs: number; slowMs: number };
    /** Another window's answer was used (the record's kind). */
    onUsed?: (kind: string) => void;
  };
  now?: () => number;
  /** Links changed in a project since a moment (API-WI-7); without it links are not followed. */
  links?: (org: string, project: string, since: string) => Promise<ChangedLink[]>;
  /** Runs the held queries again (the owners of the queries); the first check waits for it. */
  rerun?: (org: string, keys: string[]) => Promise<void>;
}

export interface QueriesDue {
  org: string;
  keys: string[];
}

export class ChangeFeed {
  private readonly marks = new Map<string, string>(); // project (lower case) → watermark
  /** Link watermark per project: the latest `changedDate` seen (not shared between windows). */
  private readonly linkMarks = new Map<string, string>();
  private readonly due = new Emitter<QueriesDue>();
  /** Queries to re-run after another window's record was adopted (the watcher, 006/FR-017). */
  readonly onQueriesDue = this.due.event;

  /** Projects loaded from the saved copy whose first check has not ended (036/FR-016). */
  private readonly unsettled = new Set<string>();
  private readonly settledEvent = new Emitter<string>();
  /** Fires the project name (lower case) when its first check ended. */
  readonly onSettled = this.settledEvent.event;

  constructor(
    private readonly reader: Reader,
    private readonly deps: FeedDeps,
  ) {}

  /**
   * Starts a project from the watermarks of its saved copy (036/FR-015): marks are set only when
   * none is held, and the project is unsettled until `firstCheck` ends.
   */
  seed(project: string, marks: { asOf?: string; linksAsOf?: string }): void {
    const slot = project.toLowerCase();
    if (marks.asOf && !this.marks.has(slot)) this.marks.set(slot, marks.asOf);
    if (marks.linksAsOf && !this.linkMarks.has(slot)) this.linkMarks.set(slot, marks.linksAsOf);
    if (marks.asOf) this.unsettled.add(slot);
  }

  /** False while a project loaded from the saved copy has not had its first check. */
  settled(project: string): boolean {
    return !this.unsettled.has(project.toLowerCase());
  }

  /**
   * The first check after a load (036/FR-005, API-DEL-1): what changed since the saved mark is read
   * again and every held query of the project runs once, so items that left are dropped. Then the
   * project is settled. A failure leaves it unsettled; the next cycle tries again.
   */
  async firstCheck(project: string): Promise<void> {
    const slot = project.toLowerCase();
    if (!this.unsettled.has(slot)) return;
    const ids = await this.project(project, false);
    const linked = await this.linkChanges(project);
    this.logCheck(ids.length, linked.length);
    const keys = [...this.reader.collections.queries.values()]
      .filter((q) => q.project.toLowerCase() === slot)
      .map((q) => q.key);
    if (keys.length > 0) await this.deps.rerun?.(this.reader.org, keys);
    this.unsettled.delete(slot);
    this.settledEvent.fire(slot);
  }

  /** The watermarks of a project, for the saved copy (036/FR-015). */
  watermarks(project: string): { asOf?: string; linksAsOf?: string } {
    const slot = project.toLowerCase();
    const asOf = this.marks.get(slot);
    const linksAsOf = this.linkMarks.get(slot);
    return { ...(asOf ? { asOf } : {}), ...(linksAsOf ? { linksAsOf } : {}) };
  }

  /** The projects of the held rows and queries. */
  private projects(): Map<string, string> {
    const out = new Map<string, string>();
    const add = (p: string) => p && !out.has(p.toLowerCase()) && out.set(p.toLowerCase(), p);
    for (const q of this.reader.collections.queries.values()) add(q.project);
    for (const r of this.reader.collections.workItems.values()) add(r.project);
    return out;
  }

  /**
   * One cycle: the feed query of each watched project, the held changed rows read again, and the
   * keys of the held queries to run again (those of a changed project; on `slow` every held query,
   * which finds the items that left, API-DEL-1). `force` (Refresh) asks even when another window did.
   */
  async cycle(kind: "fast" | "slow", o: { force?: boolean } = {}): Promise<string[]> {
    await this.reader.gate; // the saved copy is loaded before any read (036/FR-015)
    await Promise.all([...this.unsettled].map((p) => this.firstCheck(p).catch(() => undefined)));
    const projects = [...this.projects().values()];
    const changed = new Map<string, readonly number[]>();
    await Promise.all(
      projects.map(async (project) => {
        const ids = await this.project(project, o.force === true);
        // Links: on the slow cycle and after Refresh, never on the fast one.
        const linked = kind === "slow" || o.force ? await this.linkChanges(project) : [];
        this.logCheck(ids.length, linked.length);
        const all = [...new Set([...ids, ...linked])];
        if (all.length > 0) changed.set(project, all);
      }),
    );
    return this.keysDue(kind === "slow" ? undefined : changed);
  }

  /** The change check's step line (037/FR-013): counts only. */
  private logCheck(items: number, links: number): void {
    this.reader.step(() => `change check: ${items} items changed, ${links} links changed`);
  }

  /**
   * Links reported changed since the link watermark, applied to the link rows that touch a held
   * item; the held items at both ends are read again with their relations. Returns those ids.
   */
  private async linkChanges(project: string): Promise<number[]> {
    const read = this.deps.links;
    const slot = project.toLowerCase();
    const feedMark = this.marks.get(slot);
    if (!read || feedMark === undefined) return [];
    const since = this.linkMarks.get(slot);
    if (since === undefined) {
      this.linkMarks.set(slot, feedMark); // the first look starts here: no history
      return [];
    }
    const org = this.reader.org;
    const entries = await read(org, project, since);
    const c = this.reader.collections;
    const held = (id: number) => c.workItems.has(workItemKey(org, id));
    const touching = entries.filter((e) => held(e.sourceId) || held(e.targetId));
    const { add, remove } = applyReported(
      org,
      touching.map((e) => ({
        source: e.sourceId,
        target: e.targetId,
        rel: e.linkType,
        isActive: e.isActive,
      })),
    );
    c.applyLinks(add, remove);
    const ids = [...new Set(touching.flatMap((e) => [e.sourceId, e.targetId]))]
      .filter((id) => c.workItems.get(workItemKey(org, id))?.relations !== undefined)
      .sort((a, b) => a - b);
    if (ids.length > 0)
      await this.reader.want(ids, [], { relations: true, force: true, feature: FEATURE });
    const latest = entries
      .map((e) => e.changedDate ?? "")
      .sort()
      .pop();
    if (latest && latest > since) this.linkMarks.set(slot, latest);
    return ids;
  }

  /** Another window's record of a project: its changed ids are read here too, and the queries re-run. */
  async adopt(record: SharedRecord<unknown>): Promise<void> {
    const answer = record.answer;
    if (record.org.toLowerCase() !== this.reader.org.toLowerCase() || !isFeedAnswer(answer)) return;
    const project = [...this.projects().values()].find(
      (p) => p.toLowerCase() === record.project.toLowerCase(),
    );
    const mark = project ? this.marks.get(project.toLowerCase()) : undefined;
    if (
      !project ||
      mark === undefined ||
      answer.since > mark ||
      !record.asOf ||
      record.asOf <= mark
    )
      return;
    await this.apply(project, answer, record.asOf);
    const keys = this.keysDue(new Map([[project, answer.ids]]));
    if (keys.length > 0) this.due.fire({ org: this.reader.org, keys });
  }

  private keysDue(changed: ReadonlyMap<string, readonly number[]> | undefined): string[] {
    const queries = [...this.reader.collections.queries.values()];
    if (!changed) return queries.map((q) => q.key);
    const byProject = new Map<string, readonly number[]>();
    for (const [p, ids] of changed) byProject.set(p.toLowerCase(), ids);
    return queriesToRerun(
      byProject,
      queries.map((q) => ({ key: q.key, project: q.project.toLowerCase() })),
    );
  }

  /** The changed ids of the project this cycle (empty when none), after the held ones were re-read. */
  private async project(project: string, force: boolean): Promise<number[]> {
    const slot = project.toLowerCase();
    let since = this.marks.get(slot);
    const now = this.deps.now ?? Date.now;
    if (since === undefined) {
      // Nothing to look back at: start from the newest held query of the project, else from now.
      const queries = [...this.reader.collections.queries.values()].filter(
        (q) => q.project.toLowerCase() === slot && q.asOf,
      );
      since = queries.map((q) => q.asOf).sort()[queries.length - 1];
      since ??= new Date(now()).toISOString();
    }
    const from = since;
    const org = this.reader.org;
    const fetch = async () => {
      const a = await this.deps.query(org, project, feedWiql(project, from), {
        timePrecision: true,
      });
      return {
        answer: { since: from, ids: a.ids, overflow: feedOverflowed(a.ids.length) } as FeedAnswer,
        asOf: a.asOf,
      };
    };
    const shared = this.deps.shared;
    const got = shared
      ? await shared.fetch.run<FeedAnswer>({
          org,
          project,
          kind: FEED_KIND,
          intervalMs: shared.intervals().fastMs * DUE_AT,
          ...(force ? { force: true } : {}),
          // Another window's answer covers this window's mark only when it started no later.
          valid: (a): a is FeedAnswer => isFeedAnswer(a) && a.since <= from,
          fetch,
        })
      : { ...(await fetch()), source: "fetched" as const };
    if (got.source === "record") shared?.onUsed?.(FEED_KIND);
    await this.apply(project, got.answer, nextWatermark(this.marks.get(slot), got.asOf));
    return got.answer.ids;
  }

  /** Reads again the held rows among the changed ids, then moves the mark. */
  private async apply(project: string, a: FeedAnswer, asOf: string | undefined): Promise<void> {
    const slot = project.toLowerCase();
    const c = this.reader.collections;
    const heldOfProject = [...c.workItems.values()].filter((r) => r.project.toLowerCase() === slot);
    const byId = new Map(heldOfProject.map((r) => [r.id, r]));
    const ids = a.overflow
      ? [...byId.keys()].sort((x, y) => x - y)
      : idsToReread(a.ids, (id) => byId.has(id));
    const withRelations = ids.filter((id) => byId.get(id)!.relations !== undefined);
    const plain = ids.filter((id) => byId.get(id)!.relations === undefined);
    const fields = [...new Set(plain.flatMap((id) => Object.keys(byId.get(id)!.fieldsRead)))];
    await Promise.all([
      withRelations.length > 0
        ? this.reader.want(withRelations, [], { relations: true, force: true, feature: FEATURE })
        : undefined,
      plain.length > 0
        ? this.reader.want(plain, fields, { force: true, feature: FEATURE })
        : undefined,
    ]);
    if (asOf) this.marks.set(slot, asOf);
  }
}

/** One feed per organization, over that organization's reader. */
export class ChangeFeeds {
  private readonly feeds = new Map<string, ChangeFeed>();

  constructor(
    private readonly reader: (org: string) => Reader,
    private readonly deps: FeedDeps,
  ) {}

  of(org: string): ChangeFeed {
    let f = this.feeds.get(org);
    if (!f) this.feeds.set(org, (f = new ChangeFeed(this.reader(org), this.deps)));
    return f;
  }
}
