import { diskKey, type DiskCache } from "../azdo/diskCache";
import { isAzdoError } from "../azdo/errors";
import { withFeature } from "../azdo/feature";
import type { PullRequestCriteria } from "../azdo/endpoints/pullRequests";
import type {
  PolicyEvaluation,
  PullRequestAnswer,
  PullRequestIteration,
  PullRequestThread,
} from "../core/answers";
import { failureOf, finishedRunOf, testFailureOf } from "../core/ci/failure";
import { Emitter } from "../core/emitter";
import type { TimelineRecord } from "../core/pullRequests/ciLog";
import { latestVoteMoment, type PrInput } from "../core/pullRequests/events";
import type { WorkItemCard } from "../core/myWork/model";
import {
  countUnresolvedThreads,
  fingerprint,
  linkedPullRequests,
  policyInputsOf,
  prKey,
  toFact,
} from "../core/pullRequests/facts";
import {
  isFresh,
  policiesSettled,
  policyKey,
  PULL_REQUEST_CACHE_TTL_MS,
  shouldReadCompleted,
  type CachedPart,
} from "../core/pullRequests/refresh";
import {
  known,
  NO_PULL_REQUEST_FACTS,
  type Known,
  type PullRequestFact,
  type PullRequestFacts,
} from "../core/sidebar/inputs";
import type { ReviewedPr } from "../core/timeline/types";
import { votedWaitForAuthor, type ReviewInputs } from "../core/reviews/reviews";
import {
  prRuleResult,
  splitRuleResult,
  type LinkedKind,
  type PrWarning,
} from "../core/rules/prWarnings";
import { snoozeKey, type Snooze } from "../core/rules/snooze";
import { requiredChangeWarnings } from "../core/rules/requiredChanges";
import type { PullRequestRules } from "../core/rules/settings";
import { failReason } from "./branchStore";
import type { DataLayer } from "./data/dataLayer";
import { HeldCell, HeldMap, StoreLayer } from "./data/held";

// The read slice of 008 (PullRequestFacts of specs/010-sidebar/contracts/inputs.md). Per cycle:
// one list of the project's active PRs (shared with 009, research R2). Every 10 minutes: my PRs
// closed in the last 14 days (or sooner when an active PR of mine left the list, 019b FR-008). A
// linked PR missing from the active list: read by id once (completed) or every 10 minutes
// (abandoned). Per shown PR, two held parts (019b): the threads (read when missing and every 10
// minutes while the PRs tab is visible, 018 FR-009) and the policy evaluations, read again when
// their policy key moves (a push, a vote, the target commit, the unresolved count, the links), at
// most every 60 s while one runs (FR-003), and every 10 minutes while the PRs tab is visible. When
// the tab becomes shown, the parts past their TTL are read from what the last refresh held
// (rereadStale). For 009: every 10 minutes
// the PRs closed in the last 14 days that I reviewed (API-PR-15), and the iterations of an active
// PR where my vote is -5, when it changed (API-PR-13). The store reads only when asked: the sidebar asks while it is visible (010 FR-011).

const FEATURE = "pull requests";
const COMPLETED_WINDOW_MS = 14 * 24 * 60 * 60_000;
const ABANDONED_TTL_MS = 10 * 60_000;
const POLL_RUNNING_MS = 60_000;
/** Threads re-read while the PRs tab is visible (the old PULL_REQUEST_CACHE_TTL_MS). */
export const THREADS_TTL_MS = PULL_REQUEST_CACHE_TTL_MS;
const LIST_TOP = 200;
/** The `commit` of a vote moment held for a closed PR: final, never read again. */
const CLOSED = "closed";

export interface PullRequestStoreDeps {
  list: (
    org: string,
    project: string,
    criteria: PullRequestCriteria,
  ) => Promise<PullRequestAnswer[]>;
  byId: (org: string, id: number) => Promise<PullRequestAnswer>;
  evaluations: (
    org: string,
    project: string,
    projectId: string,
    prId: number,
  ) => Promise<PolicyEvaluation[]>;
  threads: (org: string, repoId: string, prId: number) => Promise<PullRequestThread[]>;
  /** The ids of the work items a PR links to (API-PR-10): one request per shown PR, kept while it is unchanged. */
  workItemIds?: (org: string, repoId: string, prId: number) => Promise<number[]>;
  /**
   * The commits each branch of a repository lacks of `target` (a short name), by branch name
   * (API-GIT-5): one request per repository and target, not per PR (020).
   */
  branchStats?: (org: string, repoId: string, target: string) => Promise<Map<string, number>>;
  /** The pushes of a PR (API-PR-5); read only for the PRs where my vote is -5. */
  iterations: (org: string, repoId: string, prId: number) => Promise<PullRequestIteration[]>;
  /**
   * 021 US2: the numbers of the PR card, each read once for something that cannot change again
   * (a push, a finished run) and kept on disk. All optional: a part without its read is absent.
   */
  iterationChanges?: (
    org: string,
    repoId: string,
    prId: number,
    iterationId: number,
    limit: number,
  ) => Promise<{ files: number; capped: boolean }>;
  testRuns?: (
    org: string,
    project: string,
    buildId: number,
  ) => Promise<
    { id: number; totalTests: number; passedTests: number; notApplicableTests?: number }[]
  >;
  runStatistics?: (org: string, project: string, runId: number) => Promise<{ failed: number }>;
  /** The first failed test of a run (API-TST-2); undefined: none. */
  failedTest?: (
    org: string,
    project: string,
    runId: number,
  ) => Promise<{ name: string; error?: string } | undefined>;
  coverage?: (org: string, project: string, buildId: number) => Promise<number | undefined>;
  timeline?: (org: string, project: string, buildId: number) => Promise<TimelineRecord[]>;
  disk?: Pick<DiskCache, "readThrough">;
  now?: () => number;
  /** The data layer of an organization (036/FR-012); absent: the store holds its own (tests). */
  layer?: (org: string) => DataLayer;
}

/** Files counted for a push before "N+" (the old card's cap). */
export const FILES_LIMIT = 99;

type Size = { files: number; capped: boolean };
type Tests = {
  passed: number;
  failed: number;
  total: number;
  /** The first run with failed tests, to name its first failure; not part of the fact. */
  failedRun?: number;
};
/** What a finished run gave; `null` is a read that worked and found nothing (kept, not read again). */
interface RunParts {
  tests?: Tests | null;
  coverage?: { pct: number } | null;
  failure?: { text: string; tip: string } | null;
}

export interface PullRequestStoreInput {
  connection: { org: string; project: string; projectId: string } | undefined;
  meId: string;
  /** 004's cards: their `pullRequestRefs` (010 T007). */
  cards: readonly Pick<WorkItemCard, "id" | "pullRequestRefs">[];
  /** The PRs tab is the drawn one: only then are the threads read again after the TTL (018 FR-009). Default false. */
  prsTabVisible?: boolean;
  /**
   * 025: the PR rules (rulesStore) and the level of a linked item, undefined while its type is not
   * read. Absent: no rule, no branch policy check. Needs no request: it reads what is held.
   */
  rules?: {
    settings: PullRequestRules;
    kindOf: (id: number) => LinkedKind | undefined;
    /** The required-changes reads (rulesStore): asked for the shown PRs, held there; absent: that rule is not checked. */
    required?: RequiredChangesAccess;
    /** 054: the live snoozes (SnoozeStore.list); absent: none. */
    snoozes?: () => readonly Snooze[];
  };
}

/** What the store asks of rulesStore for the required-changes rule (025 story 4). */
export interface RequiredChangesAccess {
  read: (pr: {
    org: string;
    project: string;
    repoId: string;
    prId: number;
    head: string;
  }) => Promise<void>;
  changedPathsOf: (repoId: string, prId: number, head: string) => readonly string[] | undefined;
  repoHasMatch: (repoId: string, paths: string) => boolean | undefined;
}

/** The held parts of a shown PR; a part is missing until its first successful read. */
interface DetailsEntry {
  evaluations?: CachedPart<PolicyEvaluation[]>;
  threads?: CachedPart<PullRequestThread[]>;
}

/**
 * The held parts of the shown PRs as rows: the evaluations in the policy rows (their policy key is
 * the row's `fp`), the threads in the thread rows (019b FR-003: keys and ages kept as metadata).
 */
class Details {
  private readonly policies: HeldMap<CachedPart<PolicyEvaluation[]>>;
  private readonly threads: HeldMap<CachedPart<PullRequestThread[]>>;

  constructor(layer: () => DataLayer | undefined) {
    const meta = (v: { key: string; readAt: number }) => ({ fp: v.key, readAt: v.readAt });
    this.policies = new HeldMap<CachedPart<PolicyEvaluation[]>>(
      layer,
      "policies",
      "evaluations",
      meta,
    );
    this.threads = new HeldMap<CachedPart<PullRequestThread[]>>(layer, "threads", "shown", meta);
  }

  get(k: string): DetailsEntry | undefined {
    const evaluations = this.policies.get(k);
    const threads = this.threads.get(k);
    if (!evaluations && !threads) return undefined;
    return { ...(evaluations ? { evaluations } : {}), ...(threads ? { threads } : {}) };
  }

  set(k: string, d: DetailsEntry): void {
    if (d.evaluations) this.policies.set(k, d.evaluations);
    if (d.threads) this.threads.set(k, d.threads);
  }

  delete(k: string): void {
    this.policies.delete(k);
    this.threads.delete(k);
  }

  keys(): string[] {
    return [...new Set([...this.policies.keys(), ...this.threads.keys()])];
  }

  clear(): void {
    this.policies.clear();
    this.threads.clear();
  }
}

/** The repository and target branch my active PRs share: one branch-stats read (020). */
interface BehindPair {
  repoId: string;
  target: string;
  key: string;
  prs: PullRequestAnswer[];
}

const HEADS = "refs/heads/";

/** API-GIT-8: branch stats against a base branch that does not exist answer 404 GitUnresolvableToCommitException. */
const isBaseBranchMissing = (e: unknown): boolean =>
  isAzdoError(e) && e.status === 404 && e.typeKey === "GitUnresolvableToCommitException";
const shortName = (ref: string) => (ref.startsWith(HEADS) ? ref.slice(HEADS.length) : ref);
const pairId = (pr: PullRequestAnswer) =>
  `${pr.repository.id.toLowerCase()}|${shortName(pr.targetRefName)}`;

type Connection = { org: string; project: string; projectId: string };

export class PullRequestStore {
  private facts: PullRequestFacts = NO_PULL_REQUEST_FACTS;
  private readonly changed = new Emitter<PullRequestFacts>();
  readonly onDidChange = this.changed.event;
  /** Shared data: rows of the organization's data layer (036/FR-012), with 019b's keys and ages. */
  private readonly layer: StoreLayer;
  private readonly activeCell: HeldCell<Known<{ prs: PullRequestAnswer[]; complete: boolean }>>;
  private readonly completedMineCell: HeldCell<{ at: number; prs: PullRequestAnswer[] }>;
  private readonly completedReviewedCell: HeldCell<{
    at: number;
    prs: PullRequestAnswer[];
    since: number;
  }>;
  private get activeList(): Known<{ prs: PullRequestAnswer[]; complete: boolean }> {
    return this.activeCell.get() ?? { status: "unknown" };
  }
  private set activeList(v: Known<{ prs: PullRequestAnswer[]; complete: boolean }>) {
    this.activeCell.set(v);
  }
  private get completedMine(): { at: number; prs: PullRequestAnswer[] } | undefined {
    return this.completedMineCell.get();
  }
  private set completedMine(v: { at: number; prs: PullRequestAnswer[] } | undefined) {
    this.completedMineCell.set(v);
  }
  /** The ids of my active PRs in the last known active list (FR-008: one that left was completed). */
  private previousActiveMine: number[] = [];
  private get completedReviewed():
    | { at: number; prs: PullRequestAnswer[]; since: number }
    | undefined {
    return this.completedReviewedCell.get();
  }
  private set completedReviewed(
    v: { at: number; prs: PullRequestAnswer[]; since: number } | undefined,
  ) {
    this.completedReviewedCell.set(v);
  }
  /** The timeline axis start (022): the closed-by-reviewer read goes back this far (API-PR-15). */
  private reviewedSince: number | undefined;
  /** My vote moment per PR (022): held for an active PR until its source commit moves. */
  private readonly voteMoments = new Map<string, { commit: string; at: string | undefined }>();
  private readonly iterations = new Map<string, { fp: string; value: PullRequestIteration[] }>();
  private readonly closed: HeldMap<{ at: number; pr: PullRequestAnswer }>;
  private readonly details: Details;
  /**
   * The behind part (020), by repository and target: the commits each branch lacks, read for the
   * source commits of my active PRs of the pair, again after 10 minutes only while the PRs tab is shown.
   * The default branch of each repository (API-GIT-1, for Retarget) is the one 013's host already
   * keeps (`defaultBranches` in extension.ts); it is not read again here.
   */
  private readonly behind = new Map<
    string,
    CachedPart<Map<string, number>> & { targetMissing?: true }
  >();
  /**
   * The threads of completed PRs, read when a card is first unfolded and kept: a completed PR cannot
   * change (020). The keys being read, and those whose last read failed (asked again on demand).
   */
  private readonly completedThreads: HeldMap<PullRequestThread[]>;
  private readonly threadsReading = new Set<string>();
  private readonly threadsFailed = new Set<string>();
  /** Size by PR and the push it was read for; parts by finished build. A failed read leaves no entry. */
  private readonly sizes = new Map<string, { commit: string; value: Size }>();
  private readonly runs: HeldMap<RunParts>;
  /** When a part last failed, so a dead endpoint is not asked at every refresh. */
  private readonly extraFailed = new Map<string, number>();
  private watched: (pr: PullRequestAnswer, meId: string) => boolean = () => false;
  private meId = "";
  /** The connected project: the snooze key of a PR warning (054/FR-002). */
  private project = "";
  private rules: PullRequestStoreInput["rules"];
  private workItemsOf = new Map<string, number[]>();
  /** The links each shown PR holds itself (not only those of my cards), keyed by what changes a PR. */
  private readonly links = new Map<string, { key: string; ids: number[] }>();
  /** Org, project and user of what is held; a change clears everything (019 FR-011). */
  private projectKey = "";
  /** Bumped when the key changes: a details read that started before it is dropped. */
  private epoch = 0;
  private pollActive = false;
  /** What the last refresh held, for the facts rebuilt without a request (rereadStaleThreads). */
  private held:
    | {
        connection: { org: string; project: string; projectId: string };
        shown: PullRequestAnswer[];
        linked: ReturnType<typeof linkedPullRequests>;
        activeByKey: Map<string, PullRequestAnswer>;
        listKnown: boolean;
        asOf: string;
      }
    | undefined;

  constructor(private readonly deps: PullRequestStoreDeps) {
    this.layer = new StoreLayer(deps.layer);
    const at = (v: { at: number }) => ({ readAt: v.at });
    const source = this.layer.current;
    this.activeCell = new HeldCell<Known<{ prs: PullRequestAnswer[]; complete: boolean }>>(
      source,
      "pullRequests",
      "active",
    );
    this.completedMineCell = new HeldCell<{ at: number; prs: PullRequestAnswer[] }>(
      source,
      "pullRequests",
      "completedMine",
      at,
    );
    this.completedReviewedCell = new HeldCell<{
      at: number;
      prs: PullRequestAnswer[];
      since: number;
    }>(source, "pullRequests", "reviewed", at);
    this.closed = new HeldMap<{ at: number; pr: PullRequestAnswer }>(
      source,
      "pullRequests",
      "closed",
      at,
    );
    this.completedThreads = new HeldMap<PullRequestThread[]>(source, "threads", "completed");
    this.runs = new HeldMap<RunParts>(source, "runs", "parts");
    this.details = new Details(source);
  }

  get value(): PullRequestFacts {
    return this.facts;
  }

  /** The project's active list of the last cycle (009 picks its reviews from it). */
  get active(): Known<{ prs: PullRequestAnswer[]; complete: boolean }> {
    return this.activeList;
  }

  /** Active PRs whose details 009 needs kept fresh too, read in the same cycle. */
  watch(predicate: (pr: PullRequestAnswer, meId: string) => boolean): void {
    this.watched = predicate;
  }

  /** The PRs closed in the last 14 days that I reviewed (009 story 3); unknown until first read. */
  get reviewedClosed(): Known<PullRequestAnswer[]> {
    return this.completedReviewed
      ? known(this.completedReviewed.prs, new Date(this.completedReviewed.at).toISOString())
      : { status: "unknown" };
  }

  /** What 009's scenario 4 reads for a PR of the active list; undefined until both were read. */
  reviewInputs(key: string): ReviewInputs | undefined {
    const k = key.toLowerCase();
    const d = this.details.get(k);
    const i = this.iterations.get(k);
    if (this.activeList.status !== "known") return undefined;
    return d?.threads && i ? { threads: d.threads.value, iterations: i.value } : undefined;
  }

  /**
   * The evaluations held for a PR of the active list (019b FR-006); none until read, and none while
   * the active list is not known: held details are never shown as current (constitution II). 0 requests.
   */
  policyRunsOf(key: string): readonly PolicyEvaluation[] {
    if (this.activeList.status !== "known") return [];
    return this.details.get(key.toLowerCase())?.evaluations?.value ?? [];
  }

  /**
   * How many commits of its target the PR's source branch lacks (020): undefined when the read
   * failed, was not made, the branch is not in the answer, or the PR moved since (constitution II).
   */
  behindOf(key: string): { count: number; target: string } | undefined {
    const pr = this.answerOf(key);
    if (!pr || pr.status !== "active" || this.activeList.status !== "known") return undefined;
    const pair = this.behindPairs().get(pairId(pr));
    const part = pair ? this.behind.get(pairId(pr)) : undefined;
    if (!pair || !part || part.key !== pair.key) return undefined;
    const count = part.value.get(shortName(pr.sourceRefName));
    return count === undefined ? undefined : { count, target: pair.target };
  }

  /**
   * Whether the PR's target branch is on the server (020 FR-003), from the branch-stats answer of
   * its pair, no new request: false only when that answer proved it missing (API-GIT-8); true when
   * the answer came; undefined when not read, failed otherwise, or the PR moved since.
   */
  targetExists(key: string): boolean | undefined {
    const pr = this.answerOf(key);
    if (!pr || pr.status !== "active" || this.activeList.status !== "known") return undefined;
    const pair = this.behindPairs().get(pairId(pr));
    const part = pair ? this.behind.get(pairId(pr)) : undefined;
    if (!pair || !part || part.key !== pair.key) return undefined;
    return part.targetMissing ? false : true;
  }

  /**
   * What 052's events read of an active PR as held (the poll reads them): the answer, the threads,
   * the iterations and the evaluations, each undefined until read. 0 requests.
   */
  eventInputOf(key: string): Omit<PrInput, "meId"> | undefined {
    const pr = this.answerOf(key);
    if (!pr || pr.status !== "active" || this.activeList.status !== "known") return undefined;
    const k = key.toLowerCase();
    const d = this.details.get(k);
    return {
      pr,
      threads: d?.threads?.value,
      iterations: this.iterations.get(k)?.value,
      evaluations: d?.evaluations?.value,
    };
  }

  /** The threads of a completed PR when read (readCompletedThreadsOf); 0 requests. */
  completedThreadsOf(key: string): readonly PullRequestThread[] | undefined {
    return this.completedThreads.get(key.toLowerCase());
  }

  /** The last read of a completed PR's threads failed (and none is going). */
  completedThreadsFailed(key: string): boolean {
    return this.threadsFailed.has(key.toLowerCase());
  }

  /**
   * Reads the threads of one completed PR held (its merged card was unfolded: the timeline of its
   * phases, 020 FR-011): one request, kept. Nothing when they are held or being read, or the PR is
   * not a completed one held. True when the read ended (held or failed): the page draws again.
   */
  async readCompletedThreadsOf(org: string, key: string): Promise<boolean> {
    const k = key.toLowerCase();
    if (this.completedThreads.has(k) || this.threadsReading.has(k)) return false;
    const pr = this.answerOf(k);
    if (!pr || pr.status !== "completed") return false;
    const epoch = this.epoch;
    this.threadsReading.add(k);
    try {
      const threads = await this.attempt(() =>
        this.deps.threads(org, pr.repository.id, pr.pullRequestId),
      );
      if (epoch !== this.epoch) return false;
      if (threads) {
        this.completedThreads.set(k, threads);
        this.threadsFailed.delete(k);
      } else this.threadsFailed.add(k);
      return true;
    } finally {
      this.threadsReading.delete(k);
    }
  }

  /** Any PR answer as a fact (a closed one has no details): for 009's history. */
  factOfAnswer(pr: PullRequestAnswer): PullRequestFact {
    return this.toFact(pr);
  }

  /** A PR as held now (active list, closed ones read, 008's completed windows); no read. */
  answerOf(key: string): PullRequestAnswer | undefined {
    const k = key.toLowerCase();
    const is = (p: PullRequestAnswer) => prKey(p.repository.id, p.pullRequestId) === k;
    return (
      (this.activeList.status === "known" ? this.activeList.value.prs.find(is) : undefined) ??
      this.closed.get(k)?.pr ??
      this.completedMine?.prs.find(is) ??
      this.completedReviewed?.prs.find(is)
    );
  }

  /** A PR of the active list as a fact, with its details when read. */
  factOf(key: string): PullRequestFact | undefined {
    if (this.activeList.status !== "known") return undefined;
    const k = key.toLowerCase();
    const pr = this.activeList.value.prs.find((p) => prKey(p.repository.id, p.pullRequestId) === k);
    return pr ? this.toFact(pr) : undefined;
  }

  /**
   * After a write of the user (008 write slice): the closed PRs are read again at the next cycle,
   * not after 10 minutes, so a completed PR does not vanish from "mine". The active list is read
   * every cycle anyway, and a PR whose status changed gets its details read again (fingerprint).
   */
  invalidate(): void {
    this.completedMine = undefined;
    this.completedReviewed = undefined;
    this.closed.clear();
  }

  clear(): void {
    this.completedMine = undefined;
    this.completedReviewed = undefined;
    this.closed.clear();
    this.details.clear();
    this.behind.clear();
    this.completedThreads.clear();
    this.threadsFailed.clear();
    this.voteMoments.clear();
    this.iterations.clear();
    this.sizes.clear();
    this.runs.clear();
    this.extraFailed.clear();
    this.previousActiveMine = [];
    this.held = undefined;
  }

  /**
   * 052 FR-013, FR-015: the read of the poll, while the sidebar may be hidden. The one active list,
   * the threads of the covered PRs (keys of `prKey`) with none held or past `pollAgeMs`, the
   * evaluations of my PRs only when their policy key moved (or none is held), and 019b FR-008's
   * completed read only when an active PR of mine left the list. Everything lands in the held
   * parts and the facts are rebuilt. No work items, no age-driven evaluations. False when nothing
   * was held yet (no refresh) or the list could not be read.
   */
  async poll(covered: ReadonlySet<string>, pollAgeMs = 0): Promise<boolean> {
    const held = this.held;
    if (!held) return false;
    const { connection } = held;
    const { org, project } = connection;
    const epoch = this.epoch;
    const now = this.now();
    const asOf = new Date(now).toISOString();
    const previous = this.activeList.status === "known" ? this.activeList.value.prs : [];
    await this.readActive(org, project, asOf);
    if (epoch !== this.epoch) return false;
    if (this.activeList.status !== "known") return false;
    await this.readCompletedMine(org, project, this.meId, now);
    if (epoch !== this.epoch) return false;
    // The list's answers replace the held ones; the PRs read by id (not in the old list) stay.
    const fromList = new Map(
      this.activeList.value.prs.map((p) => [prKey(p.repository.id, p.pullRequestId), p]),
    );
    const wasInList = new Set(previous.map((p) => prKey(p.repository.id, p.pullRequestId)));
    const activeByKey = new Map(fromList);
    for (const [k, p] of held.activeByKey)
      if (!wasInList.has(k) && !activeByKey.has(k)) activeByKey.set(k, p);
    const shown = [...activeByKey.values()].filter((p) => {
      const k = prKey(p.repository.id, p.pullRequestId);
      return p.createdBy.id === this.meId || held.linked.has(k) || this.watched(p, this.meId);
    });
    const shownKeys = new Set(shown.map((p) => prKey(p.repository.id, p.pullRequestId)));
    for (const k of this.details.keys())
      if (!shownKeys.has(k) && !covered.has(k)) this.details.delete(k);
    const targets = [...activeByKey].filter(([k]) => covered.has(k));
    await Promise.all(
      targets.map(async ([k, pr]) => {
        const d: DetailsEntry = this.details.get(k) ?? {};
        if (!d.threads || now - d.threads.readAt >= pollAgeMs) {
          const threads = await this.attempt(() =>
            this.deps.threads(org, pr.repository.id, pr.pullRequestId),
          );
          if (epoch !== this.epoch) return;
          if (threads) d.threads = { value: threads, key: "", readAt: now };
        }
        if (pr.createdBy.id === this.meId) {
          const key = policyKey(
            policyInputsOf(pr, {
              ...(d.threads ? { unresolvedThreads: countUnresolvedThreads(d.threads.value) } : {}),
              ...(this.workItemsOf.has(k) || this.links.has(k)
                ? { workItemIds: this.idsOf(k) }
                : {}),
            }),
          );
          if (!d.evaluations || d.evaluations.key !== key) {
            const value = await this.attempt(() =>
              this.deps.evaluations(org, project, connection.projectId, pr.pullRequestId),
            );
            if (epoch !== this.epoch) return;
            if (value) d.evaluations = { value, key, readAt: now };
          }
        }
        if (d.threads || d.evaluations) this.details.set(k, d);
      }),
    );
    if (epoch !== this.epoch) return false;
    this.held = { ...held, shown, activeByKey, listKnown: true, asOf };
    this.set(this.buildFacts(this.held));
    return true;
  }

  /**
   * While the poll runs (`pollMinutes` > 0) it is the only age-driven thread re-read: the 10-minute
   * TTL under `prsTabVisible` is off (052 FR-013). At 0 the 019b behaviour stays.
   */
  setPollActive(on: boolean): void {
    this.pollActive = on;
  }

  /** The project's active PRs: the one list 008 and 009 share. A failure keeps the held parts. */
  private async readActive(org: string, project: string, asOf: string): Promise<void> {
    try {
      const prs = await withFeature(FEATURE, () =>
        this.deps.list(org, project, { status: "active", top: LIST_TOP }),
      );
      this.activeList = known({ prs, complete: prs.length < LIST_TOP }, asOf);
    } catch (e) {
      this.activeList = { status: "failed", reason: failReason(e) };
    }
  }

  /** My completed PRs: every 10 minutes, or sooner when an active PR of mine left the list (019b FR-008). */
  private async readCompletedMine(
    org: string,
    project: string,
    meId: string,
    now: number,
  ): Promise<void> {
    const previousActiveIds = this.previousActiveMine;
    const activeIds =
      this.activeList.status === "known"
        ? this.activeList.value.prs.map((p) => p.pullRequestId)
        : previousActiveIds;
    if (
      shouldReadCompleted({
        readAt: this.completedMine?.at,
        previousActiveIds,
        activeIds,
        now,
      })
    ) {
      try {
        const prs = await withFeature(FEATURE, () =>
          this.deps.list(org, project, {
            status: "completed",
            creatorId: meId,
            minTime: new Date(now - COMPLETED_WINDOW_MS).toISOString(),
            queryTimeRangeType: "closed",
            top: 100,
          }),
        );
        this.completedMine = { at: now, prs };
      } catch {
        // Kept as it was: mine lists the active PRs, and the completed ones of the last read.
      }
    }
    if (this.activeList.status === "known")
      this.previousActiveMine = this.activeList.value.prs
        .filter((p) => p.createdBy.id === meId)
        .map((p) => p.pullRequestId);
  }

  /**
   * The PRs tab became shown: reads, for each held shown PR, the threads and the settled
   * evaluations past 10 minutes, then the evaluations whose key moved with the unresolved count.
   * No list, byId or iteration, and no 60 s poll. False when nothing was read (or never refreshed).
   */
  async rereadStale(): Promise<boolean> {
    const held = this.held;
    if (!held) return false;
    const now = this.now();
    const read = await Promise.all([
      ...held.shown.map((p) => this.readDetails(held.connection, p, now, true, false)),
      this.readBehind(held.connection, now, true),
    ]);
    if (!read.some(Boolean)) return false;
    this.set(this.buildFacts(held));
    return true;
  }

  /**
   * 025: the rules settings changed (or a linked item's type was read): the facts again from what is
   * held, no request. False when nothing was held yet.
   */
  recomputeRules(rules: PullRequestStoreInput["rules"]): boolean {
    this.rules = rules;
    if (!this.held) return false;
    this.set(this.buildFacts(this.held));
    return true;
  }

  async refresh(input: PullRequestStoreInput): Promise<PullRequestFacts> {
    const { connection } = input;
    if (connection) this.layer.use(connection.org);
    if (!connection) {
      this.activeList = { status: "unknown" };
      this.held = undefined;
      return this.set(NO_PULL_REQUEST_FACTS);
    }
    const key = `${connection.org}/${connection.project}/${input.meId}`.toLowerCase();
    if (key !== this.projectKey) {
      this.projectKey = key;
      this.epoch++;
      this.clear();
      this.activeList = { status: "unknown" };
      this.facts = NO_PULL_REQUEST_FACTS;
    }
    this.meId = input.meId;
    this.rules = input.rules;
    this.project = connection.project;
    const { org, project } = connection;
    const now = this.now();
    const asOf = new Date(now).toISOString();

    // 1. The project's active PRs, every cycle.
    await this.readActive(org, project, asOf);

    // 2. My completed PRs, every 10 minutes.
    await this.readCompletedMine(org, project, input.meId, now);

    // 2b. The PRs I reviewed that closed in the last 14 days, every 10 minutes (009 story 3).
    await this.readReviewedClosed(org, project, input.meId, now);

    // 3. Linked PRs not in the active list, by id.
    const linked = linkedPullRequests(input.cards);
    this.workItemsOf = new Map([...linked].map(([k, v]) => [k, v.workItemIds]));
    const activeByKey = new Map(
      (this.activeList.status === "known" ? this.activeList.value.prs : []).map((p) => [
        prKey(p.repository.id, p.pullRequestId),
        p,
      ]),
    );
    const listKnown = this.activeList.status === "known";
    // A PR seen active again is no closed one (the closed entry would outlive its status).
    for (const k of activeByKey.keys()) this.closed.delete(k);
    await Promise.all(
      [...linked].map(async ([k, ref]) => {
        if (activeByKey.has(k) || !listKnown) return;
        const hit = this.closed.get(k);
        if (hit && (hit.pr.status === "completed" || now - hit.at < ABANDONED_TTL_MS)) return;
        try {
          const pr = await withFeature(FEATURE, () => this.deps.byId(org, ref.id));
          if (pr.status === "active") {
            activeByKey.set(k, pr);
            this.closed.delete(k);
          } else this.closed.set(k, { at: now, pr });
        } catch {
          // Unreadable (another project, no access): it stays absent from `linked`.
        }
      }),
    );

    // 4. Details of the PRs shown: mine, linked and 009's.
    const shown = [...activeByKey.values()].filter((p) => {
      const k = prKey(p.repository.id, p.pullRequestId);
      return p.createdBy.id === input.meId || linked.has(k) || this.watched(p, input.meId);
    });
    const shownKeys = new Set(shown.map((p) => prKey(p.repository.id, p.pullRequestId)));
    // 025 story 4: the reads of the required-changes rule, only when it is on; the rulesStore
    // fires when they finish and the facts are recomputed then (no wait here).
    const required = this.rules?.required;
    if (required && this.rules && this.rules.settings.requiredChanges.length > 0) {
      for (const p of shown) {
        const head = p.lastMergeSourceCommit?.commitId;
        if (p.status !== "active" || p.isDraft === true || !head) continue;
        void required
          .read({ org, project, repoId: p.repository.id, prId: p.pullRequestId, head })
          .catch(() => undefined);
      }
    }
    // Held details go only after a list that was read: a failed list shows none, and keeps them.
    if (listKnown) {
      for (const k of this.details.keys()) if (!shownKeys.has(k)) this.details.delete(k);
      for (const k of this.links.keys()) if (!shownKeys.has(k)) this.links.delete(k);
      for (const k of this.sizes.keys()) if (!shownKeys.has(k)) this.sizes.delete(k);
    }
    // The links first: the evaluations' key holds them, so they are read once under their final key.
    await Promise.all(
      shown.map(async (p) => {
        await this.readLinks(org, p);
        return this.readDetails(connection, p, now, input.prsTabVisible === true, true);
      }),
    );
    // 4a0. Size, tests, coverage and failure: once per push and per finished run (021).
    await Promise.all(shown.map((p) => this.readExtras(connection, p, now)));
    // 4a. The behind part: one read per repository and target of my active PRs.
    await this.readBehind(connection, now, input.prsTabVisible === true);
    // 4b. The pushes of the PRs where my vote is -5, when the PR changed (009 scenario 4).
    await Promise.all(
      shown
        .filter((p) => votedWaitForAuthor(p, input.meId))
        .map((p) => this.readIterations(org, p)),
    );

    // 5. The facts.
    this.held = { connection, shown, linked, activeByKey, listKnown, asOf };
    return this.set(this.buildFacts(this.held));
  }

  private buildFacts(held: {
    linked: ReturnType<typeof linkedPullRequests>;
    activeByKey: Map<string, PullRequestAnswer>;
    listKnown: boolean;
    asOf: string;
  }): PullRequestFacts {
    const { linked, activeByKey, listKnown, asOf } = held;
    const input = { meId: this.meId };
    const completedPrs = this.completedMine?.prs ?? [];
    const mine: Known<PullRequestFact[]> =
      this.activeList.status === "failed"
        ? this.activeList
        : this.activeList.status === "known"
          ? known(
              [
                ...this.activeList.value.prs.filter((p) => p.createdBy.id === input.meId),
                ...completedPrs.filter(
                  (p) => !activeByKey.has(prKey(p.repository.id, p.pullRequestId)),
                ),
              ].map((p) => this.toFact(p)),
              asOf,
            )
          : { status: "unknown" };

    // A failed list keeps the linked PRs of the last read (the cards still show them).
    const previousLinked = this.facts.linked.status === "known" ? this.facts.linked.value : {};
    const linkedFacts: Record<string, PullRequestFact> = {};
    for (const k of linked.keys()) {
      const pr =
        activeByKey.get(k) ??
        this.closed.get(k)?.pr ??
        completedPrs.find((p) => prKey(p.repository.id, p.pullRequestId) === k);
      if (pr) linkedFacts[k] = this.toFact(pr);
      else if (!listKnown && previousLinked[k]) linkedFacts[k] = previousLinked[k];
    }
    const linkedKnown: Known<Record<string, PullRequestFact>> =
      listKnown || Object.keys(linkedFacts).length > 0 || linked.size === 0
        ? known(linkedFacts, asOf)
        : this.activeList.status === "failed"
          ? this.activeList
          : { status: "unknown" };

    return { mine, linked: linkedKnown };
  }

  private toFact(pr: PullRequestAnswer): PullRequestFact {
    const k = prKey(pr.repository.id, pr.pullRequestId);
    // Details are those of an active PR, and only while the active list is known (never old ones as current).
    const d =
      pr.status === "active" && this.activeList.status === "known"
        ? this.details.get(k)
        : undefined;
    const fact = toFact(
      pr,
      d?.evaluations && d.threads
        ? { evaluations: d.evaluations.value, threads: d.threads.value }
        : undefined,
      this.meId,
      this.idsOf(k),
    );
    return this.withRules(pr, this.withDetails(fact, pr, d, k), d, k);
  }

  /**
   * 025: the team rules and the branch policy on an active PR's fact, from what is held (0 requests).
   * An error or warning of the user's own PR keeps it from "Ready to merge" (FR-006); the links are
   * read before the linked-item and auto-complete rules say anything (scenario 2.4).
   */
  private withRules(
    pr: PullRequestAnswer,
    fact: PullRequestFact,
    d: DetailsEntry | undefined,
    k: string,
  ): PullRequestFact {
    if (!this.rules || pr.status !== "active") return fact;
    const read = this.links.get(k)?.ids;
    const mine = pr.createdBy.id === this.meId;
    const rules = prRuleResult(
      {
        status: pr.status,
        isDraft: pr.isDraft === true,
        title: pr.title,
        ...(pr.description !== undefined ? { description: pr.description } : {}),
        authorId: pr.createdBy.id,
        reviewers: (pr.reviewers ?? []).map((r) => ({
          id: r.id,
          isRequired: r.isRequired === true,
          ...(r.hasDeclined ? { hasDeclined: true } : {}),
          ...(r.isContainer ? { isContainer: true } : {}),
        })),
        autoComplete: pr.autoCompleteSetBy !== undefined,
        ...(pr.completionOptions ? { completionOptions: pr.completionOptions } : {}),
        ...(read ? { linked: this.idsOf(k).map(this.rules.kindOf) } : {}),
        ...(d?.evaluations ? { evaluations: d.evaluations.value } : {}),
      },
      this.rules.settings,
      mine,
    );
    const extra = this.requiredChanges(pr);
    const all = !extra.length
      ? rules
      : mine
        ? { warnings: [...(rules?.warnings ?? []), ...extra] }
        : {
            warnings: [],
            reviewerNote: [
              ...(rules?.reviewerNote ?? []),
              ...extra.map(({ rule, subject, text }) => ({
                rule,
                ...(subject !== undefined ? { subject } : {}),
                text,
              })),
            ],
          };
    if (!all) return fact;
    // Snoozed warnings leave the list and the station (054/FR-004), never "Ready to merge".
    const notReady = all.warnings.length > 0 && fact.statusId === "ready";
    const snoozes = this.rules.snoozes?.() ?? [];
    const shown = snoozes.length
      ? splitRuleResult(
          all,
          (l) =>
            snoozeKey({
              project: this.project,
              kind: "pr",
              id: pr.pullRequestId,
              rule: l.rule,
              ...(l.subject !== undefined ? { subject: l.subject } : {}),
            }),
          snoozes,
          this.now(),
        )
      : all;
    return {
      ...fact,
      rules: shown,
      ...(notReady
        ? { statusId: "policy", statusLabel: "Fix the warnings", nothingBlocks: false }
        : {}),
    };
  }

  /**
   * The required-changes warnings of a published active PR, from what rulesStore holds (0 requests):
   * nothing while a read is missing (II). Only the user's own PR keeps the Add label action.
   */
  private requiredChanges(pr: PullRequestAnswer): PrWarning[] {
    const rules = this.rules;
    const head = pr.lastMergeSourceCommit?.commitId;
    const list = rules?.settings.requiredChanges ?? [];
    if (!rules?.required || !head || pr.isDraft === true || list.length === 0) return [];
    const labels = (pr.labels ?? []).filter((l) => l.active !== false).map((l) => l.name);
    const warnings = requiredChangeWarnings(
      list,
      rules.required.changedPathsOf(pr.repository.id, pr.pullRequestId, head),
      labels,
      (rc) => rules.required?.repoHasMatch(pr.repository.id, rc.paths),
    );
    return pr.createdBy.id === this.meId
      ? warnings
      : warnings.map(({ rule, subject, text, severity, concern }) => ({
          rule,
          ...(subject !== undefined ? { subject } : {}),
          text,
          severity,
          concern,
        }));
  }

  private withDetails(
    fact: PullRequestFact,
    pr: PullRequestAnswer,
    d: DetailsEntry | undefined,
    k: string,
  ): PullRequestFact {
    if (!d) return fact;
    // Held parts, 0 requests; the size only while it is that of the PR's current push.
    const size = this.sizes.get(k);
    const run = d.evaluations ? finishedRunOf(d.evaluations.value) : undefined;
    const parts = run ? this.runs.get(String(run.buildId)) : undefined;
    return {
      ...fact,
      ...(size && size.commit === (pr.lastMergeSourceCommit?.commitId ?? "")
        ? { size: size.value }
        : {}),
      ...(parts?.tests
        ? {
            tests: {
              passed: parts.tests.passed,
              failed: parts.tests.failed,
              total: parts.tests.total,
            },
          }
        : {}),
      ...(parts?.coverage ? { coverage: parts.coverage } : {}),
      ...(parts?.failure ? { failure: parts.failure } : {}),
    };
  }

  /**
   * One read through the disk: the held (final) answer when there is one, else the network one,
   * kept when `keep` says so. A failure is undefined, not kept, and not asked again for 10 minutes.
   */
  private async extra<T>(
    id: string,
    now: number,
    key: string,
    accept: (m: Record<string, number | string | boolean | undefined>) => boolean,
    metadata: Record<string, number | string | boolean>,
    read: () => Promise<T>,
  ): Promise<{ value: T } | undefined> {
    const failedAt = this.extraFailed.get(id);
    if (failedAt !== undefined && now - failedAt < THREADS_TTL_MS) return undefined;
    try {
      const run = () => withFeature(FEATURE, read);
      const value = this.deps.disk
        ? await this.deps.disk.readThrough<T>({ key, accept, read: run, keep: () => metadata })
        : await run();
      this.extraFailed.delete(id);
      return { value };
    } catch {
      this.extraFailed.set(id, now);
      return undefined;
    }
  }

  /** The size of the PR's last push and the parts of its last finished run, each only when new. */
  private async readExtras(
    connection: Connection,
    pr: PullRequestAnswer,
    now: number,
  ): Promise<void> {
    const epoch = this.epoch;
    const { org, project } = connection;
    const k = prKey(pr.repository.id, pr.pullRequestId);
    const commit = pr.lastMergeSourceCommit?.commitId ?? "";
    const { iterationChanges, iterations } = this.deps;
    if (iterationChanges && commit && this.sizes.get(k)?.commit !== commit) {
      const read = await this.extra<Size | null>(
        `size:${k}`,
        now,
        diskKey(org, project, "prSize", k),
        (m) => m["commit"] === commit,
        { commit },
        async () => {
          const list = await iterations(org, pr.repository.id, pr.pullRequestId);
          const last = list.reduce<number | undefined>(
            (max, i) => (max === undefined || i.id > max ? i.id : max),
            undefined,
          );
          return last === undefined
            ? null
            : iterationChanges(org, pr.repository.id, pr.pullRequestId, last, FILES_LIMIT);
        },
      );
      if (read && epoch === this.epoch && read.value)
        this.sizes.set(k, { commit, value: read.value });
    }
    const evaluations = this.details.get(k)?.evaluations?.value;
    const run = evaluations ? finishedRunOf(evaluations) : undefined;
    if (run) await this.readRun(connection, run.buildId, run.failed, now, epoch);
  }

  /** The tests, coverage and failure of one finished build; a part that failed stays unset. */
  private async readRun(
    connection: Connection,
    buildId: number,
    failed: boolean,
    now: number,
    epoch: number,
  ): Promise<void> {
    const { org, project } = connection;
    const d = this.deps;
    const parts: RunParts = this.runs.get(String(buildId)) ?? {};
    const part = <T>(name: string, read: (() => Promise<T>) | undefined) =>
      read
        ? this.extra<T | null>(
            `${name}:${buildId}`,
            now,
            diskKey(org, project, `run-${name}`, buildId),
            (m) => m["final"] === true,
            { final: true },
            async () => (await read()) ?? null,
          )
        : undefined;
    // Only the parts not read yet: a part that failed is asked again after 10 minutes (`extra`).
    if (parts.tests === undefined) {
      const tests = await part<Tests | null>(
        "tests",
        d.testRuns && (() => this.testsOf(org, project, buildId)),
      );
      if (tests) parts.tests = tests.value;
    }
    if (parts.coverage === undefined) {
      const coverage = await part<number | null>(
        "coverage",
        d.coverage && (async () => (await d.coverage!(org, project, buildId)) ?? null),
      );
      if (coverage) parts.coverage = coverage.value === null ? null : { pct: coverage.value };
    }
    // Why it failed: the first failing test when tests failed (one read of that run), else the failed step.
    if (failed && parts.failure === undefined && parts.tests !== undefined) {
      const run = parts.tests?.failed ? parts.tests.failedRun : undefined;
      const read = parts.tests?.failed
        ? run !== undefined && d.failedTest
          ? async () => {
              const test = await d.failedTest!(org, project, run);
              return test ? testFailureOf(test) : null;
            }
          : undefined
        : d.timeline && (async () => failureOf(await d.timeline!(org, project, buildId)) ?? null);
      const failure = await part<{ text: string; tip: string } | null>("failure", read);
      if (failure) parts.failure = failure.value;
    }
    if (epoch === this.epoch) this.runs.set(String(buildId), parts);
  }

  private async testsOf(org: string, project: string, buildId: number): Promise<Tests | null> {
    const runs = await this.deps.testRuns!(org, project, buildId);
    const counted = runs.map((r) => ({
      id: r.id,
      total: r.totalTests - (r.notApplicableTests ?? 0),
      passed: r.passedTests,
    }));
    const total = counted.reduce((n, r) => n + r.total, 0);
    if (total <= 0) return null;
    const passed = counted.reduce((n, r) => n + r.passed, 0);
    // Statistics only for a run that has tests which did not pass (API-TST-2).
    const withFailures = counted.filter((r) => r.total > r.passed);
    const stats = this.deps.runStatistics;
    const counts = stats
      ? await Promise.all(withFailures.map((r) => stats(org, project, r.id)))
      : [];
    const failed = counts.reduce((n, s) => n + s.failed, 0);
    const failedRun = withFailures[counts.findIndex((s) => s.failed > 0)]?.id;
    return { passed, failed, total, ...(failedRun !== undefined ? { failedRun } : {}) };
  }

  /**
   * The threads, then the evaluations of a shown PR, each only when due; true when a part was read.
   * `poll`: a pending evaluation is read again after 60 s (a refresh, not the tab shown).
   */
  private async readDetails(
    connection: Connection,
    pr: PullRequestAnswer,
    now: number,
    prsTabVisible: boolean,
    poll: boolean,
  ): Promise<boolean> {
    const k = prKey(pr.repository.id, pr.pullRequestId);
    const epoch = this.epoch;
    const d: DetailsEntry = this.details.get(k) ?? {};
    const threadsDue =
      !d.threads || (prsTabVisible && !this.pollActive && now - d.threads.readAt >= THREADS_TTL_MS);
    const readThreads = threadsDue
      ? this.attempt(() => this.deps.threads(connection.org, pr.repository.id, pr.pullRequestId))
      : undefined;
    const evaluate = () =>
      this.attempt(() =>
        this.deps.evaluations(
          connection.org,
          connection.project,
          connection.projectId,
          pr.pullRequestId,
        ),
      );
    // First read: both in parallel; the evaluations are stored under the key of the threads just read.
    const early = !d.evaluations ? evaluate() : undefined;
    let read = false;
    const threads = await readThreads;
    if (epoch !== this.epoch) return false;
    if (threads) {
      d.threads = { value: threads, key: "", readAt: now };
      read = true;
    }
    const key = policyKey(
      policyInputsOf(pr, {
        ...(d.threads ? { unresolvedThreads: countUnresolvedThreads(d.threads.value) } : {}),
        ...(this.workItemsOf.has(k) || this.links.has(k) ? { workItemIds: this.idsOf(k) } : {}),
      }),
    );
    const held = d.evaluations;
    const due =
      early !== undefined ||
      !held ||
      !isFresh(held, key, now, Infinity) ||
      this.evaluationsAged(held, pr, now, prsTabVisible, poll);
    if (due) {
      const value = await (early ?? evaluate());
      if (epoch !== this.epoch) return false;
      if (value) {
        d.evaluations = { value, key, readAt: now };
        read = true;
      }
    }
    if (d.threads || d.evaluations) this.details.set(k, d);
    return read;
  }

  /** My active PRs by repository and target, with the key of each pair: their source commits. */
  private behindPairs(): Map<string, BehindPair> {
    const pairs = new Map<string, BehindPair>();
    if (this.activeList.status !== "known") return pairs;
    for (const pr of this.activeList.value.prs) {
      if (pr.createdBy.id !== this.meId) continue;
      const id = pairId(pr);
      const pair = pairs.get(id) ?? {
        repoId: pr.repository.id,
        target: shortName(pr.targetRefName),
        key: "",
        prs: [],
      };
      pair.prs.push(pr);
      pairs.set(id, pair);
    }
    for (const pair of pairs.values())
      pair.key = pair.prs
        .map((p) => `${p.pullRequestId}:${p.lastMergeSourceCommit?.commitId ?? ""}`)
        .sort()
        .join(",");
    return pairs;
  }

  /**
   * Port of the old fetchBehind (BEHIND_TTL_MS): a pair is read when never read, when a source
   * commit of its PRs changed, or after 10 minutes while the PRs tab is shown. A failed read keeps
   * the part as it was (its old key no longer matches: no value). True when a pair was read.
   */
  private async readBehind(
    connection: Connection,
    now: number,
    prsTabVisible: boolean,
  ): Promise<boolean> {
    const stats = this.deps.branchStats;
    if (!stats || this.activeList.status !== "known") return false;
    const epoch = this.epoch;
    const pairs = this.behindPairs();
    for (const id of this.behind.keys()) if (!pairs.has(id)) this.behind.delete(id);
    const reads = await Promise.all(
      [...pairs].map(async ([id, pair]) => {
        const held = this.behind.get(id);
        const due =
          !held || held.key !== pair.key || (prsTabVisible && now - held.readAt >= THREADS_TTL_MS);
        if (!due) return false;
        let value: Map<string, number> | undefined;
        let targetMissing = false;
        try {
          value = await withFeature(FEATURE, () => stats(connection.org, pair.repoId, pair.target));
        } catch (e) {
          // Only this answer proves the target branch is gone (API-GIT-8); any other failure is unknown.
          if (!isBaseBranchMissing(e)) return false;
          value = new Map();
          targetMissing = true;
        }
        if (epoch !== this.epoch) return false;
        this.behind.set(id, {
          value,
          key: pair.key,
          readAt: now,
          ...(targetMissing ? { targetMissing: true as const } : {}),
        });
        return true;
      }),
    );
    return reads.some(Boolean);
  }

  /**
   * The PRs closed since the window's start that I reviewed (API-PR-15), every 10 minutes, and at
   * once when the window grows (the axis start moved back). Kept as it was when the read fails.
   */
  private async readReviewedClosed(
    org: string,
    project: string,
    meId: string,
    now: number,
  ): Promise<void> {
    const since = Math.min(now - COMPLETED_WINDOW_MS, this.reviewedSince ?? Infinity);
    const held = this.completedReviewed;
    const due =
      shouldReadCompleted({ readAt: held?.at, previousActiveIds: [], activeIds: [], now }) ||
      (held !== undefined && since < held.since);
    if (!due) return;
    try {
      const prs = await withFeature(FEATURE, () =>
        this.deps.list(org, project, {
          status: "completed",
          reviewerId: meId,
          minTime: new Date(since).toISOString(),
          queryTimeRangeType: "closed",
          top: 100,
        }),
      );
      this.completedReviewed = { at: now, prs, since };
    } catch {
      // Kept as it was: the history shows what was read last, or only the active PRs.
    }
  }

  /** The timeline no longer shows reviews: the closed-by-reviewer read goes back to 14 days again. */
  forgetReviewedSince(): void {
    this.reviewedSince = undefined;
  }

  /**
   * The PRs I reviewed (voted on, not mine) with the moment of my vote, for the timeline (022).
   * The closed ones go back to `sinceMs` (the axis start); the vote moment is the `publishedDate` of
   * my `VoteUpdate` thread: one read per PR, kept on disk for a closed PR, again for an active one
   * only when its source commit moved. A failed read leaves the PR without a moment (II).
   */
  async reviewedWithVotes(
    connection: Connection,
    meId: string,
    sinceMs: number,
  ): Promise<Known<ReviewedPr[]>> {
    if (this.activeList.status !== "known") return { status: "unknown" };
    const now = this.deps.now?.() ?? Date.now();
    this.reviewedSince = sinceMs;
    await this.readReviewedClosed(connection.org, connection.project, meId, now);
    const seen = new Set<string>();
    const picked: { pr: PullRequestAnswer; vote: number }[] = [];
    const closed = (this.completedReviewed?.prs ?? []).filter(
      (p) => (p.closedDate ?? "") >= new Date(sinceMs).toISOString(),
    );
    for (const pr of [...this.activeList.value.prs, ...closed]) {
      const k = prKey(pr.repository.id, pr.pullRequestId);
      if (seen.has(k)) continue;
      seen.add(k);
      const vote = (pr.reviewers ?? []).find((r) => r.id === meId)?.vote;
      if (pr.isDraft || pr.createdBy.id === meId || !vote) continue;
      picked.push({ pr, vote });
    }
    const epoch = this.epoch;
    const rows = await Promise.all(
      picked.map(async ({ pr, vote }) => ({
        pr: this.toFact(pr),
        vote,
        ...(await this.voteMoment(connection, pr, meId, now).then((votedAt) =>
          votedAt ? { votedAt } : {},
        )),
      })),
    );
    if (epoch !== this.epoch) return { status: "unknown" };
    return known(rows, this.activeList.asOf);
  }

  private async voteMoment(
    connection: Connection,
    pr: PullRequestAnswer,
    meId: string,
    now: number,
  ): Promise<string | undefined> {
    const k = prKey(pr.repository.id, pr.pullRequestId);
    const read = async () =>
      latestVoteMoment(
        await this.deps.threads(connection.org, pr.repository.id, pr.pullRequestId),
        meId,
      ) ?? null;
    if (pr.status !== "active") {
      // A closed PR's threads are final: held for the session, kept on disk across restarts.
      const held = this.voteMoments.get(k);
      if (held?.commit === CLOSED) return held.at;
      const got = await this.extra<string | null>(
        `vote:${k}`,
        now,
        diskKey(connection.org, connection.project, "prVote", `${k}|${meId}`),
        () => true,
        { final: true },
        read,
      );
      if (got) this.voteMoments.set(k, { commit: CLOSED, at: got.value ?? undefined });
      return got?.value ?? undefined;
    }
    const commit = pr.lastMergeSourceCommit?.commitId ?? "";
    const held = this.voteMoments.get(k);
    if (held && held.commit === commit) return held.at;
    const failedAt = this.extraFailed.get(`vote:${k}`);
    if (failedAt !== undefined && now - failedAt < THREADS_TTL_MS) return held?.at;
    const got = await this.attempt(read);
    if (got === undefined) {
      this.extraFailed.set(`vote:${k}`, now);
      return held?.at;
    }
    this.extraFailed.delete(`vote:${k}`);
    this.voteMoments.set(k, { commit, at: got ?? undefined });
    return got ?? undefined;
  }

  private evaluationsAged(
    held: CachedPart<PolicyEvaluation[]>,
    pr: PullRequestAnswer,
    now: number,
    prsTabVisible: boolean,
    poll: boolean,
  ): boolean {
    const age = now - held.readAt;
    if (!policiesSettled(held.value)) return poll && !pr.isDraft && age >= POLL_RUNNING_MS;
    return prsTabVisible && age >= THREADS_TTL_MS;
  }

  /** A read that fails keeps the part as it was (and so its key and time): it is tried again next refresh. */
  private async attempt<T>(read: () => Promise<T>): Promise<T | undefined> {
    try {
      return await withFeature(FEATURE, read);
    } catch {
      return undefined;
    }
  }

  /** The links of a shown PR: read when not held, and again only when it changed (a push or its status). */
  private async readLinks(org: string, pr: PullRequestAnswer): Promise<void> {
    if (!this.deps.workItemIds) return;
    const k = prKey(pr.repository.id, pr.pullRequestId);
    const key = `${pr.lastMergeSourceCommit?.commitId ?? ""}|${pr.status}`;
    if (this.links.get(k)?.key === key) return;
    const ids = await this.attempt(() =>
      this.deps.workItemIds!(org, pr.repository.id, pr.pullRequestId),
    );
    if (ids) this.links.set(k, { key, ids });
  }

  /** The work items of a PR: those of my cards first, then the ones its own links add. */
  private idsOf(k: string): number[] {
    const own = this.workItemsOf.get(k) ?? [];
    const read = this.links.get(k)?.ids ?? [];
    return [...own, ...read.filter((id) => !own.includes(id))];
  }

  private async readIterations(org: string, pr: PullRequestAnswer): Promise<void> {
    const k = prKey(pr.repository.id, pr.pullRequestId);
    const fp = fingerprint(pr);
    if (this.iterations.get(k)?.fp === fp) return;
    try {
      const value = await withFeature(FEATURE, () =>
        this.deps.iterations(org, pr.repository.id, pr.pullRequestId),
      );
      this.iterations.set(k, { fp, value });
    } catch {
      // Kept as it was: without iterations the PR is not listed as updated (constitution II).
    }
  }

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  private set(next: PullRequestFacts): PullRequestFacts {
    if (JSON.stringify(next) !== JSON.stringify(this.facts)) {
      this.facts = next;
      this.changed.fire(next);
    }
    return this.facts;
  }

  dispose(): void {
    this.changed.dispose();
  }
}
