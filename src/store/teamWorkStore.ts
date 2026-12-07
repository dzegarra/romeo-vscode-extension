import type { WiqlAnswer } from "../azdo/endpoints/wiql";
import type { PullRequestCriteria } from "../azdo/endpoints/pullRequests";
import { isAzdoError } from "../azdo/errors";
import { withFeature } from "../azdo/feature";
import type { PullRequestAnswer, PullRequestThread } from "../core/answers";
import { Emitter } from "../core/emitter";
import { parseRelations } from "../core/links/parseRelations";
import type { WorkItem } from "../core/myWork/model";
import { workItemKey } from "./data/collections";
import { rowToItem } from "./data/items";
import type { Reader, ReadFn } from "./data/reader";
import { readerOver } from "./data/readers";
import { attemptKey } from "../core/team/attempt";
import { effectivePeople, type Entry } from "../core/team/people";
import {
  COMPLETED_PAGE,
  buildsOfPrs,
  buildsSince,
  ciOf,
  draftPublication,
  earliestStart,
  isFullPage,
  keepCompleted,
  linkedFromItems,
  planPrReads,
  planPublicationReads,
  prKeyOf,
  waitingFor,
  type BuildLite,
  type CiState,
  type WaitingMatch,
} from "../core/team/pullRequests";
import { assigneeOf, chunk, requirementTypes, teamQuery, withoutRemoved } from "../core/team/query";
import {
  IDLE_SNAPSHOT,
  type PersonWork,
  type TeamSnapshot,
  type TeamWorkContext,
  type WaitingPr,
} from "../core/team/snapshot";
import type { TeamPeopleStore } from "./teamPeopleStore";

// The work of the people chosen for the whole-team views (015 US2, FR-004..FR-009): one query
// for their items, batch reads of 200, the PRs their items link, and the CI state of those PRs.
// It knows nothing of the timeline: it gives a snapshot any view draws, and loads only when a
// view asks (`request()`, on each draw) while a whole-team view is shown, in Whole team, and only
// for a new attempt key: never on a timer, and a failed attempt waits for a key change or Retry.
// Everything it asks is logged as `teamView`. Cost of a first load: 1 query, 1 batch of the items,
// 1 of their tasks, the completed PR list (1 page), a few single PRs, 1 build list: see the test.
// An unreadable PR, build or team gives less, silently (constitution II); only the query or a
// batch failing makes the state "failed".

export const TEAM_FEATURE = "teamView";
/** Requests in flight at once, for every fan-out of this store (TEAM-7). */
export const TEAM_IN_FLIGHT = 6;
/** The build list is cut here; a PR it cannot vouch for has no CI state (API-BLD-8). */
export const BUILDS_TOP = 500;

interface BuildsRead {
  sinceMs: number;
  cut: boolean;
  oldest: number;
  byPr: Map<number, BuildLite[]>;
}
/** Completed-list pages read at most (200 PRs each). */
export const COMPLETED_PAGES = 5;

export type PeopleSource = Pick<
  TeamPeopleStore,
  | "scope"
  | "people"
  | "teams"
  | "members"
  | "membersState"
  | "membersDue"
  | "loadMembers"
  | "onDidChange"
>;

export interface TeamWorkDeps {
  people: PeopleSource;
  /** What the host knows now; undefined while the user's own data has not loaded. */
  context: () => TeamWorkContext | undefined;
  /** A whole-team view is visible and connected (the timeline now, the Track board later). */
  shown: () => boolean;
  /** The ids of the items assigned to the user (004): never drawn in another's section (FR-005). */
  ownIds: () => ReadonlySet<number>;
  /** An item the user's store holds, read with its relations or not: not read again (FR-005). */
  held: (id: number) => { item: WorkItem; expanded: boolean } | undefined;
  /** 008's active list of the project, as held; undefined: 008 has not read it (it is read here). */
  active: () => { prs: readonly PullRequestAnswer[]; complete: boolean } | undefined;
  query: (org: string, project: string, wiql: string) => Promise<WiqlAnswer>;
  /** The reader of an organization's data layer (036); without it, one over `read` (tests). */
  reader?: (org: string) => Reader;
  read?: ReadFn;
  listPrs: (
    org: string,
    project: string,
    criteria: PullRequestCriteria,
  ) => Promise<PullRequestAnswer[]>;
  prById: (org: string, id: number) => Promise<PullRequestAnswer>;
  /** API-BLD-8: the PR builds of the project queued since `minTime`, newest first. */
  builds: (org: string, project: string, minTime: string, top: number) => Promise<BuildLite[]>;
  /** API-PR-4: the threads of a PR, read for the date it left draft (TEAM-6). */
  threads: (org: string, repoId: string, prId: number) => Promise<PullRequestThread[]>;
  now?: () => number;
}

const byId = (a: number, b: number): number => a - b;

type Loaded = Pick<
  TeamSnapshot,
  "people" | "items" | "pullRequests" | "ci" | "context" | "reviewsKnown"
>;

/** What a load found, and the publication dates it still has to read (US3). */
interface Fetched {
  loaded: Loaded;
  /** The PRs that wait for each person (by identity id, lower-cased). */
  matches: ReadonlyMap<string, readonly WaitingMatch[]>;
  /** The PRs whose threads are read now: at most 20 per load. */
  reads: readonly WaitingMatch[];
}

export class TeamWorkStore {
  private readonly changed = new Emitter<void>();
  readonly onDidChange = this.changed.event;
  /** The last answer (or idle, or failed); `loadingText` overlays it while something loads. */
  private settled: TeamSnapshot = IDLE_SNAPSHOT;
  private loadingText: string | undefined;
  /** Bumped by `clear()`, `refresh()` and each load: an older answer sets and fires nothing. */
  private generation = 0;
  private refreshes = 0;
  /** Refresh waits for the user's own reload: no load until `release()` (FR-007, one load). */
  private holding = false;
  private lastKey: string | undefined;
  /** `org/project` the data belongs to: another one drops it and any answer in flight. */
  private scopeKey: string | undefined;
  /** The generation of the load in flight, if any. */
  private loadingGen: number | undefined;
  /** What the snapshot was before the load in flight started: back to it when that is abandoned. */
  private rollback: TeamSnapshot | undefined;
  private chosen: boolean | undefined;
  /** Closed PRs never change: read once, kept (FR-008). */
  private readonly closed = new Map<string, PullRequestAnswer>();
  /** Linked PRs that could not be read: not asked again in the session. */
  private readonly unreachable = new Set<string>();
  /** CI by `<PR key>:<last commit>`, kept only when no run was pending. */
  private readonly ciKept = new Map<string, CiState>();
  /** The runs of each PR's last merge commit, as read for the CI (no new request: 017 FR-012). */
  private readonly runsHeld = new Map<string, BuildLite[]>();
  /** The runs of a completed or abandoned PR's last commit: final, read once (FR-012). */
  private readonly runsKept = new Map<string, BuildLite[]>();
  /** Drafts (by `<key>:<commit>`) whose extra read found no cover: not asked again (FR-012). */
  private readonly runsAsked = new Set<string>();
  /** When a PR left draft (null: it never was one), read once and kept for the session (TEAM-6). */
  private readonly published = new Map<string, string | null>();
  /** PRs whose threads could not be read: the creation date, silently, until Retry or Refresh. */
  private readonly publicationFailed = new Set<string>();
  private inFlight = 0;
  private readonly waiting: (() => void)[] = [];

  constructor(private readonly deps: TeamWorkDeps) {
    deps.people.onDidChange(() => this.request());
  }

  /** The runs of the last merge commit of a PR, as held from the CI read (none: not held). */
  runsOf(key: string): readonly BuildLite[] {
    return this.runsHeld.get(key) ?? [];
  }

  get snapshot(): TeamSnapshot {
    return this.loadingText === undefined
      ? { ...this.settled, ...this.choice() }
      : {
          ...this.settled,
          ...this.choice(),
          state: "loading",
          loading: this.loadingText,
        };
  }

  private choice(): { chosen?: boolean } {
    return this.chosen === undefined ? {} : { chosen: this.chosen };
  }

  /** The members text outlives its cause (unticked, Mine and back): drop it unless a load runs. */
  private dropStaleText(): void {
    if (this.loadingText === undefined || this.loadingGen !== undefined) return;
    this.loadingText = undefined;
    this.changed.fire();
  }

  /**
   * Asks to load, if something changed since the last attempt: cheap and safe on every draw.
   * Nothing at all in Mine, while hidden or disconnected, and nothing when nobody is chosen.
   */
  request(): void {
    if (this.holding) return;
    const d = this.deps;
    if (!this.viewing()) {
      this.abandon();
      this.dropStaleText();
      return;
    }
    const chosen = d.people.people().length > 0 || d.people.teams().length > 0;
    if (chosen !== this.chosen) {
      this.chosen = chosen;
      this.changed.fire();
    }
    const ctx = d.context();
    if (!ctx) return;
    const where = `${ctx.org}/${ctx.project}`.toLowerCase();
    if (this.scopeKey !== undefined && this.scopeKey !== where) this.forget();
    this.scopeKey = where;
    const ticked = d.people.teams().filter((t) => t.projectId);
    // Members past their hour are read once more (US1): new members give a new attempt key.
    const unasked = ticked.filter(
      (t) => d.people.membersState(t.id) === undefined || d.people.membersDue(t.id),
    );
    // After this call the state is "loading", and the store tells us when the members arrive.
    if (unasked.length > 0) void d.people.loadMembers(unasked);
    // A team still loading is not "nobody chosen": its members decide who is shown.
    const reading = ticked.filter(
      (t) =>
        d.people.membersState(t.id)?.state !== "ready" &&
        d.people.membersState(t.id)?.state !== "failed",
    );
    if (reading.length > 0) {
      this.setLoadingText(
        `Loading the team's work: members of ${reading.map((t) => t.name).join(", ")}, then their work items`,
      );
      return;
    }
    const entries = effectivePeople({
      user: ctx.user,
      people: d.people.people(),
      teams: ticked,
      members: d.people.members(),
    });
    // No known requirement type: no query, so no request, and no claim about anyone's items.
    if (entries.length === 0 || requirementTypes(ctx.backlogs.values()).length === 0) {
      this.lastKey = undefined;
      // Nobody to ask for: no request at all. Tell the views once, not on every draw.
      if (this.settled.state !== "idle" || this.loadingText !== undefined) {
        this.generation++;
        this.settle({ ...IDLE_SNAPSHOT });
      }
      return;
    }
    const key = `${where}|${attemptKey({
      userRevision: ctx.userRevision,
      people: entries.map((e) => e.person),
      teams: ticked,
      iterations: ctx.groups.map((g) => g.sprint.id),
      refresh: this.refreshes,
    })}`;
    if (key === this.lastKey) {
      this.dropStaleText();
      return;
    }
    this.lastKey = key;
    void this.load(ctx, entries, ++this.generation);
  }

  /** An answer nobody waits for any more: newer attempt, Refresh, clear, or the view is gone. */
  private dropped(generation: number): boolean {
    return generation !== this.generation || !this.viewing();
  }

  /** A whole-team view is shown, in Whole team: otherwise nothing is asked, nothing goes on. */
  private viewing(): boolean {
    return this.deps.people.scope() === "team" && this.deps.shown();
  }

  /**
   * A load in flight whose view is gone (Mine, tab hidden): its later steps ask nothing, its
   * answer is dropped, the people shown before come back, and the next request loads again.
   */
  private abandon(): void {
    if (this.loadingGen === undefined) return;
    this.generation++;
    this.loadingGen = undefined;
    this.lastKey = undefined;
    this.loadingText = undefined;
    if (this.rollback) this.settled = this.rollback;
    this.rollback = undefined;
    this.changed.fire();
  }

  /** Retry (the footer's): a new attempt key, so the failed load is read again. */
  retry(): void {
    this.holding = false;
    this.refreshes++;
    this.unreachable.clear();
    this.publicationFailed.clear();
    this.request();
  }

  /**
   * Refresh: the load in flight is dropped and the next draw reads again. Closed PRs are kept:
   * they cannot change.
   */
  refresh(options: { wait?: boolean } = {}): void {
    this.generation++;
    this.refreshes++;
    // A PR that failed once (a 429, a timeout) is asked again.
    this.unreachable.clear();
    this.publicationFailed.clear();
    // CI of a finished run is read again too: a rerun of the same commit may have changed it.
    this.ciKept.clear();
    this.loadingGen = undefined;
    this.rollback = undefined;
    this.loadingText = undefined;
    // The note of the publications being read belongs to the answer this Refresh drops.
    this.dropReading();
    // `wait`: the user's reload started by this Refresh is not over; `release()` loads once.
    this.holding = options.wait === true;
    this.request();
  }

  /** Refresh is waiting for the user's reload (`refresh({ wait: true })` without `release()`). */
  get isWaiting(): boolean {
    return this.holding;
  }

  /** The user's reload ended (or failed): the one load of this Refresh can start. */
  release(): void {
    if (!this.holding) return;
    this.holding = false;
    this.request();
  }

  /** Another organization or signed out: everything is forgotten, the answer in flight is dropped. */
  clear(): void {
    this.holding = false;
    this.scopeKey = undefined;
    this.forget();
  }

  /** Drops what is held and the answer in flight (another project or organization, signed out). */
  private forget(): void {
    this.generation++;
    this.lastKey = undefined;
    this.closed.clear();
    this.unreachable.clear();
    this.ciKept.clear();
    this.runsKept.clear();
    this.runsAsked.clear();
    this.runsHeld.clear();
    this.published.clear();
    this.publicationFailed.clear();
    this.loadingGen = undefined;
    this.rollback = undefined;
    this.loadingText = undefined;
    this.settle({ ...IDLE_SNAPSHOT });
  }

  /** Takes "Reading when N pull requests were published" off the answer; nothing reads them now. */
  private dropReading(): void {
    if (this.settled.loading === undefined) return;
    const { loading: _reading, ...rest } = this.settled;
    this.settled = rest;
    this.changed.fire();
  }

  private settle(next: TeamSnapshot): void {
    this.loadingText = undefined;
    this.settled = next;
    this.changed.fire();
  }

  private setLoadingText(text: string): void {
    if (this.loadingText === text) return;
    this.loadingText = text;
    this.changed.fire();
  }

  private async load(
    ctx: TeamWorkContext,
    entries: readonly Entry[],
    generation: number,
  ): Promise<void> {
    // The answer of the attempt before this one, to go back to when this one fails.
    const before = this.settled;
    // The people are known now: their sections can draw (loading) while the work is read.
    const known = new Map(before.people.map((p) => [p.person.id.toLowerCase(), p]));
    this.settled = {
      ...before,
      people: entries.map(
        (e): PersonWork =>
          known.get(e.person.id.toLowerCase()) ?? {
            person: e.person,
            ...(e.via !== undefined ? { via: e.via } : {}),
            itemIds: [],
            waiting: [],
          },
      ),
    };
    this.setLoadingText(
      `Loading the team's work: the work items of ${entries.length} ${entries.length === 1 ? "person" : "people"}`,
    );
    this.loadingGen = generation;
    this.rollback = before;
    try {
      const { loaded, matches, reads } = await withFeature(TEAM_FEATURE, () =>
        this.fetch(ctx, entries, generation),
      );
      if (generation !== this.generation) return;
      if (!this.viewing()) return this.abandon();
      this.loadingGen = undefined;
      this.rollback = undefined;
      this.settle({
        state: "ready",
        ...loaded,
        ...(reads.length > 0
          ? {
              loading: `Reading when ${reads.length} pull request${reads.length === 1 ? " was" : "s were"} published`,
            }
          : {}),
      });
      // The rows are drawn from their creation date now; the dates come one by one (TEAM-6).
      if (reads.length > 0) void this.readPublications(ctx, matches, reads, generation);
    } catch (e) {
      if (generation !== this.generation) return;
      if (!this.viewing()) return this.abandon();
      this.loadingGen = undefined;
      this.rollback = undefined;
      const message = isAzdoError(e) ? e.message : e instanceof Error ? e.message : String(e);
      // Unknown means silent: no section claims "no work item" when the work could not be read.
      this.settle({ ...before, state: "failed", error: message });
    }
  }

  private async fetch(
    ctx: TeamWorkContext,
    entries: readonly Entry[],
    generation: number,
  ): Promise<Fetched> {
    const people = entries.map((e) => e.person);
    const wiql = teamQuery({
      people,
      iterationPaths: ctx.groups.map((g) => g.sprint.path),
      types: requirementTypes(ctx.backlogs.values()),
    });
    const none: Fetched["matches"] = new Map();
    const work = (
      itemIds: Map<string, number[]>,
      items: Map<number, WorkItem>,
      matches: Fetched["matches"] = none,
      reads: Fetched["reads"] = [],
    ): Fetched => ({
      loaded: {
        people: entries.map((e): PersonWork => ({
          person: e.person,
          ...(e.via !== undefined ? { via: e.via } : {}),
          itemIds: (itemIds.get(e.person.id.toLowerCase()) ?? []).sort(byId),
          waiting: this.waitingOf(
            matches.get(e.person.id.toLowerCase()) ?? [],
            new Set(reads.map((m) => m.key)),
          ),
        })),
        items,
        pullRequests: new Map(),
        ci: new Map(),
        context: ctx,
      },
      matches,
      reads,
    });
    if (!wiql) return work(new Map(), new Map());

    // An answer no one waits for any more (Refresh, clear, a newer attempt) asks nothing further.
    // The view going away (Mine, tab hidden) ends it too: nothing further is asked.
    const stale = (): boolean => this.dropped(generation);
    const answer = await this.deps.query(ctx.org, ctx.project, wiql);
    if (stale()) return work(new Map(), new Map());
    // The query is held in the layer as ids and the answer's time (036/FR-004).
    this.readerFor(ctx.org).collections.applyQueries([
      {
        key: `team-work:${ctx.org}:${ctx.project}:${people
          .map((p) => p.id.toLowerCase())
          .sort()
          .join(",")}`,
        project: ctx.project,
        ids: answer.ids,
        asOf: answer.asOf,
      },
    ]);
    const own = this.deps.ownIds();
    const items = new Map<number, WorkItem>();
    await this.readInto(
      ctx.org,
      answer.ids.filter((id) => !own.has(id)),
      items,
      generation,
    );
    if (stale()) return work(new Map(), new Map());

    // Whose items they are, by identity id, else sign-in name; the Removed ones are not shown.
    const itemIds = new Map<string, number[]>();
    const shown: WorkItem[] = [];
    for (const w of withoutRemoved([...items.values()], ctx.process)) {
      const who = assigneeOf(w, people);
      if (!who || !answer.ids.includes(w.id)) continue;
      shown.push(w);
      const k = who.id.toLowerCase();
      itemIds.set(k, [...(itemIds.get(k) ?? []), w.id]);
    }

    // Their tasks, in one more batch (the items of the user's store are reused, not read).
    const children = new Set<number>();
    for (const w of shown)
      for (const c of parseRelations(w.relations).children) if (!items.has(c)) children.add(c);
    await this.readInto(ctx.org, [...children].sort(byId), items, generation);
    if (stale()) return work(new Map(), new Map());

    const linked = linkedFromItems(
      [...items.values()].filter((w) => shown.some((s) => s.id === w.id) || children.has(w.id)),
    );
    const active = await this.activeListOf(ctx, generation);
    if (stale()) return work(new Map(), new Map());
    const pullRequests = await this.pullRequestsOf(ctx, linked, active.prs, generation);
    if (stale()) return work(new Map(), new Map());
    const ci = await this.ciOf(ctx, pullRequests, generation);

    // What waits for each person's review, from the same active list: no request per person (US3).
    // A list that may be short gives no list and no claim, rather than a short one.
    const matches = new Map<string, WaitingMatch[]>();
    for (const e of entries)
      matches.set(
        e.person.id.toLowerCase(),
        active.complete ? waitingFor(active.prs, e.person, ctx.user) : [],
      );
    const wanted = [...matches.values()].flat().map((m) => ({
      key: m.key,
      creationDate: m.pr.creationDate,
    }));
    const planned = new Set(
      planPublicationReads(wanted, {
        known: this.published,
        failed: this.publicationFailed,
      }),
    );
    const reads = [...matches.values()]
      .flat()
      .filter((m, i, all) => planned.has(m.key) && all.findIndex((x) => x.key === m.key) === i);
    const done = work(itemIds, items, matches, reads);
    return {
      ...done,
      loaded: { ...done.loaded, pullRequests, ci, reviewsKnown: active.complete },
    };
  }

  /** The waiting rows of a person: the publication read, else the creation date (TEAM-6). */
  private waitingOf(matches: readonly WaitingMatch[], loading: ReadonlySet<string>): WaitingPr[] {
    return matches.map((m) => ({
      key: m.key,
      pr: m.pr,
      required: m.required,
      yours: m.yours,
      publishedAt: this.published.get(m.key) ?? m.pr.creationDate,
      ...(loading.has(m.key) ? { loading: true } : {}),
    }));
  }

  /** Reads the threads of these PRs once each, then draws the rows from their publication. */
  private async readPublications(
    ctx: TeamWorkContext,
    matches: Fetched["matches"],
    reads: readonly WaitingMatch[],
    generation: number,
  ): Promise<void> {
    await withFeature(TEAM_FEATURE, () =>
      Promise.all(
        reads.map((m) =>
          this.limited(async () => {
            if (this.dropped(generation)) return;
            try {
              const threads = await this.deps.threads(
                ctx.org,
                m.pr.repository.id,
                m.pr.pullRequestId,
              );
              if (generation === this.generation)
                this.published.set(m.key, draftPublication(threads) ?? null);
            } catch {
              // Unreadable: the creation date, silently (constitution II).
              if (generation === this.generation) this.publicationFailed.add(m.key);
            }
          }),
        ),
      ),
    );
    if (generation !== this.generation) return;
    const { loading: _reading, ...rest } = this.settled;
    this.settle({
      ...rest,
      people: this.settled.people.map((p) => ({
        ...p,
        waiting: this.waitingOf(matches.get(p.person.id.toLowerCase()) ?? [], new Set()),
      })),
    });
  }

  private readonly readers = new Map<string, Reader>();

  private readerFor(org: string): Reader {
    if (this.deps.reader) return this.deps.reader(org);
    let r = this.readers.get(org);
    if (!r) this.readers.set(org, (r = readerOver(org, this.deps.read!, this.deps.now)));
    return r;
  }

  /** Reads these items in batches of 200, the user's store's copies (with relations) first. */
  private async readInto(
    org: string,
    ids: readonly number[],
    into: Map<number, WorkItem>,
    generation: number,
  ): Promise<void> {
    const todo: number[] = [];
    for (const id of new Set(ids)) {
      const held = this.deps.held(id);
      if (held?.expanded) into.set(id, held.item);
      else if (!into.has(id)) todo.push(id);
    }
    await Promise.all(
      chunk(todo).map((ids200) =>
        this.limited(async () => {
          if (this.dropped(generation)) return;
          // Held rows are kept current by the change feed (036): only what is missing is read.
          const reader = this.readerFor(org);
          await reader.want(ids200, [], { relations: true, feature: TEAM_FEATURE });
          reader.layer.touch(ids200);
          for (const id of ids200) {
            const row = reader.collections.workItems.get(workItemKey(org, id));
            if (row) into.set(id, rowToItem(row));
          }
        }),
      ),
    );
  }

  /**
   * The project's active PRs: 008's list as held, else one read here, silent when it fails (the
   * linked PRs and the waiting lists then come from the single reads and the creation dates).
   */
  private async activeListOf(
    ctx: TeamWorkContext,
    generation: number,
  ): Promise<{ prs: readonly PullRequestAnswer[]; complete: boolean }> {
    const held = this.deps.active();
    if (held) return held;
    try {
      const prs = await this.limited(async () => {
        if (this.dropped(generation)) return [];
        return this.deps.listPrs(ctx.org, ctx.project, {
          status: "active",
          top: COMPLETED_PAGE,
        });
      });
      // A full page may have a next one: the list is short, and says so (API-PR-17).
      return { prs, complete: !isFullPage(prs.length) };
    } catch {
      // Unreadable is not empty: no waiting list is drawn from it (constitution II).
      return { prs: [], complete: false };
    }
  }

  /** TEAM-3: 008's active list, one completed list since the first start, then single reads. */
  private async pullRequestsOf(
    ctx: TeamWorkContext,
    linked: ReturnType<typeof linkedFromItems>,
    active: readonly PullRequestAnswer[],
    generation: number,
  ): Promise<Map<string, PullRequestAnswer>> {
    const out = new Map<string, PullRequestAnswer>();
    if (linked.size === 0) return out;
    const activeMap = new Map(active.map((p) => [prKeyOf(p.repository.id, p.pullRequestId), p]));
    for (const l of linked.values()) {
      const pr = activeMap.get(l.key) ?? this.closed.get(l.key);
      if (pr) out.set(l.key, pr);
    }
    let missing = planPrReads({
      linked,
      active: activeMap,
      closed: this.closed,
      unreachable: this.unreachable,
    });
    const since = earliestStart(ctx.groups.map((g) => g.sprint.start));
    if (missing.length > 0 && since) {
      const wanted = new Set(missing.map((m) => m.key));
      try {
        for (let page = 0; page < COMPLETED_PAGES && !this.dropped(generation); page++) {
          const got = await this.limited(async () => {
            if (this.dropped(generation)) return [];
            return this.deps.listPrs(ctx.org, ctx.project, {
              status: "completed",
              minTime: since,
              queryTimeRangeType: "closed",
              top: COMPLETED_PAGE,
              skip: page * COMPLETED_PAGE,
            });
          });
          for (const pr of keepCompleted(got, wanted, since)) {
            const k = prKeyOf(pr.repository.id, pr.pullRequestId);
            if (generation !== this.generation) return out;
            this.closed.set(k, pr);
            out.set(k, pr);
            wanted.delete(k);
          }
          if (!isFullPage(got.length) || wanted.size === 0) break;
        }
      } catch {
        // The list is unreadable: the single reads below take over.
      }
      missing = missing.filter((m) => !this.closed.has(m.key));
    }
    await Promise.all(
      missing.map((m) =>
        this.limited(async () => {
          if (this.dropped(generation)) return;
          try {
            const pr = await this.deps.prById(ctx.org, m.id);
            if (generation !== this.generation) return;
            if (pr.status === "active") out.set(m.key, pr);
            else {
              this.closed.set(m.key, pr);
              out.set(m.key, pr);
            }
          } catch {
            if (generation === this.generation) this.unreachable.add(m.key);
          }
        }),
      ),
    );
    return out;
  }

  /** TEAM-7, API-BLD-8: the CI of the active published PRs, kept by last commit once no run is pending. */
  private async ciOf(
    ctx: TeamWorkContext,
    prs: ReadonlyMap<string, PullRequestAnswer>,
    generation: number,
  ): Promise<Map<string, CiState>> {
    const ci = new Map<string, CiState>();
    const toRead = new Map<string, PullRequestAnswer[]>();
    // Draft, completed and abandoned PRs: only their runs (to open one), never a CI state.
    const others = new Map<string, PullRequestAnswer[]>();
    for (const [key, pr] of prs) {
      const commitId = pr.lastMergeCommit?.commitId ?? "";
      const project = pr.repository.project?.name ?? ctx.project;
      if (pr.status !== "active" || pr.isDraft) {
        const kept = this.runsKept.get(`${key}:${commitId}`);
        if (kept) {
          if (kept.length > 0) this.runsHeld.set(key, kept);
        } else if (this.runsAsked.has(`${key}:${commitId}`)) {
          // Asked once without cover: not again until the commit changes.
        } else others.set(project, [...(others.get(project) ?? []), pr]);
        continue;
      }
      const kept = this.ciKept.get(`${key}:${commitId}`);
      if (kept) ci.set(key, kept);
      else toRead.set(project, [...(toRead.get(project) ?? []), pr]);
    }
    const nowMs = (this.deps.now ?? Date.now)();
    const projects = new Set([...toRead.keys(), ...others.keys()]);
    for (const project of projects) {
      const list = toRead.get(project) ?? [];
      const rest = [...(others.get(project) ?? [])];
      const reads: BuildsRead[] = [];
      const since = buildsSince(list);
      if (since && !this.dropped(generation)) {
        const read = await this.readBuilds(ctx, project, since, generation);
        if (read) {
          reads.push(read);
          this.applyCi(read, list, nowMs, generation, ci);
        }
      }
      let open = this.holdRuns(rest, reads, generation);
      // One more request for the draft and completed PRs no list covered; never for abandoned.
      const wanted = open.filter((p) => p.status !== "abandoned");
      const extraSince = buildsSince(wanted);
      if (extraSince && !this.dropped(generation)) {
        const read = await this.readBuilds(ctx, project, extraSince, generation);
        if (!this.dropped(generation)) {
          if (read) open = this.holdRuns(open, [read], generation);
          // Still uncovered (cut list, or unreadable): not asked again for the same commit.
          for (const pr of open) {
            if (pr.status === "abandoned") continue;
            const commit = pr.lastMergeCommit?.commitId ?? "";
            const id = `${prKeyOf(pr.repository.id, pr.pullRequestId)}:${commit}`;
            if (pr.status === "completed") this.runsKept.set(id, []);
            else this.runsAsked.add(id);
          }
        }
      }
    }
    return ci;
  }

  private async readBuilds(
    ctx: TeamWorkContext,
    project: string,
    since: string,
    generation: number,
  ): Promise<BuildsRead | undefined> {
    let builds: BuildLite[];
    try {
      builds = await this.limited(async () => {
        if (this.dropped(generation)) return [];
        return this.deps.builds(ctx.org, project, since, BUILDS_TOP);
      });
    } catch {
      return undefined; // unreadable: no CI state, silently
    }
    const oldest = Math.min(
      ...builds.map((b) => Date.parse(b.queueTime ?? "")).filter((t) => !Number.isNaN(t)),
    );
    return {
      sinceMs: Date.parse(since),
      cut: builds.length >= BUILDS_TOP,
      oldest,
      byPr: buildsOfPrs(builds),
    };
  }

  /** The runs of the draft, completed and abandoned PRs a list covers; the others are returned. */
  private holdRuns(
    prs: readonly PullRequestAnswer[],
    reads: readonly BuildsRead[],
    generation: number,
  ): PullRequestAnswer[] {
    const open: PullRequestAnswer[] = [];
    for (const pr of prs) {
      const createdMs = Date.parse(pr.creationDate);
      const read = reads.find((r) => createdMs >= r.sinceMs && (!r.cut || createdMs >= r.oldest));
      if (!read) {
        open.push(pr);
        continue;
      }
      if (this.dropped(generation)) continue;
      const key = prKeyOf(pr.repository.id, pr.pullRequestId);
      const commit = pr.lastMergeCommit?.commitId;
      const runs = read.byPr
        .get(pr.pullRequestId)
        ?.filter((b) => commit !== undefined && b.sourceVersion === commit);
      if (runs && runs.length > 0) this.runsHeld.set(key, runs);
      // A draft may still be given a run; a closed PR's last commit will not.
      if (pr.status !== "active" && commit !== undefined)
        this.runsKept.set(`${key}:${commit}`, runs ?? []);
    }
    return open;
  }

  private applyCi(
    read: BuildsRead,
    list: readonly PullRequestAnswer[],
    nowMs: number,
    generation: number,
    ci: Map<string, CiState>,
  ): void {
    {
      const { cut, oldest, byPr } = read;
      for (const pr of list) {
        const createdMs = Date.parse(pr.creationDate);
        if (Number.isNaN(createdMs)) continue;
        // A cut list holds every build of the PRs created after its oldest build, no more.
        const complete = !cut || createdMs >= oldest;
        if (!complete) continue;
        // Only the runs of the PR's last merge commit count (their `sourceVersion`, API-BLD-2):
        // an older commit's run, even a later one, says nothing of what is there now. Runs of
        // other commits only, or a commit not known: no state.
        const commit = pr.lastMergeCommit?.commitId;
        const runs = byPr.get(pr.pullRequestId);
        const ofCommit = runs?.filter((b) => commit !== undefined && b.sourceVersion === commit);
        if (runs && runs.length > 0 && ofCommit?.length === 0) continue;
        const key = prKeyOf(pr.repository.id, pr.pullRequestId);
        if (ofCommit && ofCommit.length > 0 && !this.dropped(generation))
          this.runsHeld.set(key, ofCommit);
        const r = ciOf(ofCommit, {
          complete,
          createdMs,
          nowMs,
        });
        if (!r) continue;
        ci.set(key, r.state);
        // "none" is never kept: a build queued later on the same commit must be seen.
        if (r.final && r.state !== "none" && commit !== undefined && !this.dropped(generation))
          this.ciKept.set(`${key}:${commit}`, r.state);
      }
    }
  }

  private async limited<T>(task: () => Promise<T>): Promise<T> {
    while (this.inFlight >= TEAM_IN_FLIGHT) {
      await new Promise<void>((resolve) => this.waiting.push(resolve));
    }
    this.inFlight++;
    try {
      return await task();
    } finally {
      this.inFlight--;
      this.waiting.shift()?.();
    }
  }
}
