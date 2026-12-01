import { withFeature } from "../azdo/feature";
import type { PullRequestCriteria } from "../azdo/endpoints/pullRequests";
import type {
  PolicyEvaluation,
  PullRequestAnswer,
  PullRequestIteration,
  PullRequestThread,
} from "../core/answers";
import { Emitter } from "../core/emitter";
import type { WorkItemCard } from "../core/myWork/model";
import {
  fingerprint,
  linkedPullRequests,
  prKey,
  toFact,
  type PrDetails,
} from "../core/pullRequests/facts";
import {
  known,
  NO_PULL_REQUEST_FACTS,
  type Known,
  type PullRequestFact,
  type PullRequestFacts,
} from "../core/sidebar/inputs";
import { votedWaitForAuthor, type ReviewInputs } from "../core/reviews/reviews";
import { failReason } from "./branchStore";

// The read slice of 008 (PullRequestFacts of specs/010-sidebar/contracts/inputs.md). Per cycle:
// one list of the project's active PRs (shared with 009, research R2). Every 10 minutes: my PRs
// closed in the last 14 days. A linked PR missing from the active list: read by id once
// (completed) or every 10 minutes (abandoned). Evaluations and threads of a shown PR: when it
// changed, and at most every 60 s while an evaluation runs (FR-003). The threads alone (one request
// per shown PR) are read again every 10 minutes while the PRs tab is visible, never while it is
// hidden (018 FR-009: the unresolved count of the cards); when the tab becomes shown, only the
// stale threads are read, from what the last refresh held (rereadStaleThreads). For 009: every 10 minutes
// the PRs closed in the last 14 days that I reviewed (API-PR-15), and the iterations of an active
// PR where my vote is -5, when it changed (API-PR-13). The store reads only when asked: the sidebar asks while it is visible (010 FR-011).

const FEATURE = "pull requests";
const COMPLETED_EVERY_MS = 10 * 60_000;
const COMPLETED_WINDOW_MS = 14 * 24 * 60 * 60_000;
const ABANDONED_TTL_MS = 10 * 60_000;
const POLL_RUNNING_MS = 60_000;
/** Threads re-read while the PRs tab is visible (the old PULL_REQUEST_CACHE_TTL_MS). */
export const THREADS_TTL_MS = 10 * 60_000;
const LIST_TOP = 200;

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
  /** The pushes of a PR (API-PR-5); read only for the PRs where my vote is -5. */
  iterations: (org: string, repoId: string, prId: number) => Promise<PullRequestIteration[]>;
  now?: () => number;
}

export interface PullRequestStoreInput {
  connection: { org: string; project: string; projectId: string } | undefined;
  meId: string;
  /** 004's cards: their `pullRequestRefs` (010 T007). */
  cards: readonly Pick<WorkItemCard, "id" | "pullRequestRefs">[];
  /** The PRs tab is the drawn one: only then are the threads read again after the TTL (018 FR-009). Default false. */
  prsTabVisible?: boolean;
}

interface DetailsEntry {
  fp: string;
  at: number;
  /** When the threads were last read. */
  threadsAt: number;
  value: PrDetails;
  /** An evaluation was queued or running: read again after 60 s. */
  pending: boolean;
}

const PENDING = new Set(["queued", "running"]);

export class PullRequestStore {
  private facts: PullRequestFacts = NO_PULL_REQUEST_FACTS;
  private readonly changed = new Emitter<PullRequestFacts>();
  readonly onDidChange = this.changed.event;
  private activeList: Known<{ prs: PullRequestAnswer[]; complete: boolean }> = {
    status: "unknown",
  };
  private completedMine: { at: number; prs: PullRequestAnswer[] } | undefined;
  private completedReviewed: { at: number; prs: PullRequestAnswer[] } | undefined;
  private readonly iterations = new Map<string, { fp: string; value: PullRequestIteration[] }>();
  private readonly closed = new Map<string, { at: number; pr: PullRequestAnswer }>();
  private readonly details = new Map<string, DetailsEntry>();
  private watched: (pr: PullRequestAnswer, meId: string) => boolean = () => false;
  private meId = "";
  private workItemsOf = new Map<string, number[]>();
  private projectKey = "";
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

  constructor(private readonly deps: PullRequestStoreDeps) {}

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
    return d && i ? { threads: d.value.threads, iterations: i.value } : undefined;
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
    this.iterations.clear();
    this.held = undefined;
  }

  /**
   * The PRs tab became shown: reads only the threads past their TTL, one request per stale shown PR
   * (none when all are fresh), then rebuilds the facts from what is held. No list, evaluation, byId,
   * iteration. False when nothing was read (or never refreshed).
   */
  async rereadStaleThreads(): Promise<boolean> {
    const held = this.held;
    if (!held) return false;
    const now = this.now();
    const read = await Promise.all(
      held.shown.map((p) => this.rereadThreads(held.connection, p, now)),
    );
    if (!read.some(Boolean)) return false;
    this.set(this.buildFacts(held));
    return true;
  }

  async refresh(input: PullRequestStoreInput): Promise<PullRequestFacts> {
    const { connection } = input;
    if (!connection) {
      this.activeList = { status: "unknown" };
      this.held = undefined;
      return this.set(NO_PULL_REQUEST_FACTS);
    }
    const key = `${connection.org}/${connection.project}`.toLowerCase();
    if (key !== this.projectKey) {
      this.projectKey = key;
      this.clear();
      this.activeList = { status: "unknown" };
      this.facts = NO_PULL_REQUEST_FACTS;
    }
    this.meId = input.meId;
    const { org, project } = connection;
    const now = this.now();
    const asOf = new Date(now).toISOString();

    // 1. The project's active PRs, every cycle.
    try {
      const prs = await withFeature(FEATURE, () =>
        this.deps.list(org, project, { status: "active", top: LIST_TOP }),
      );
      this.activeList = known({ prs, complete: prs.length < LIST_TOP }, asOf);
    } catch (e) {
      this.activeList = { status: "failed", reason: failReason(e) };
    }

    // 2. My completed PRs, every 10 minutes.
    if (!this.completedMine || now - this.completedMine.at >= COMPLETED_EVERY_MS) {
      try {
        const prs = await withFeature(FEATURE, () =>
          this.deps.list(org, project, {
            status: "completed",
            creatorId: input.meId,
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

    // 2b. The PRs I reviewed that closed in the last 14 days, every 10 minutes (009 story 3).
    if (!this.completedReviewed || now - this.completedReviewed.at >= COMPLETED_EVERY_MS) {
      try {
        const prs = await withFeature(FEATURE, () =>
          this.deps.list(org, project, {
            status: "completed",
            reviewerId: input.meId,
            minTime: new Date(now - COMPLETED_WINDOW_MS).toISOString(),
            queryTimeRangeType: "closed",
            top: 100,
          }),
        );
        this.completedReviewed = { at: now, prs };
      } catch {
        // Kept as it was: the history shows what was read last, or only the active PRs.
      }
    }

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
    await Promise.all(
      [...linked].map(async ([k, ref]) => {
        if (activeByKey.has(k) || !listKnown) return;
        const hit = this.closed.get(k);
        if (hit && (hit.pr.status === "completed" || now - hit.at < ABANDONED_TTL_MS)) return;
        try {
          const pr = await withFeature(FEATURE, () => this.deps.byId(org, ref.id));
          if (pr.status === "active") activeByKey.set(k, pr);
          else this.closed.set(k, { at: now, pr });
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
    await Promise.all(
      shown.map((p) => this.readDetails(connection, p, now, input.prsTabVisible === true)),
    );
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
    const d = this.details.get(k);
    return toFact(
      pr,
      d && d.fp === fingerprint(pr) ? d.value : d?.value,
      this.meId,
      this.workItemsOf.get(k) ?? [],
    );
  }

  private async readDetails(
    connection: { org: string; project: string; projectId: string },
    pr: PullRequestAnswer,
    now: number,
    prsTabVisible: boolean,
  ): Promise<void> {
    const k = prKey(pr.repository.id, pr.pullRequestId);
    const fp = fingerprint(pr);
    const d = this.details.get(k);
    const due = !d || d.fp !== fp || (d.pending && !pr.isDraft && now - d.at >= POLL_RUNNING_MS);
    if (!due) {
      // Only the threads: the count of unresolved comments moves without the PR changing.
      if (prsTabVisible) await this.rereadThreads(connection, pr, now);
      return;
    }
    try {
      const [evaluations, threads] = await withFeature(FEATURE, () =>
        Promise.all([
          this.deps.evaluations(
            connection.org,
            connection.project,
            connection.projectId,
            pr.pullRequestId,
          ),
          this.deps.threads(connection.org, pr.repository.id, pr.pullRequestId),
        ]),
      );
      this.details.set(k, {
        fp,
        at: now,
        threadsAt: now,
        value: { evaluations, threads },
        pending: evaluations.some((e) => e.configuration.isEnabled && PENDING.has(e.status)),
      });
    } catch {
      // Kept as it was: the fact says "unknown" CI until a read succeeds.
    }
  }

  /** The threads of a PR whose entry is past the TTL; true when they were read. */
  private async rereadThreads(
    connection: { org: string },
    pr: PullRequestAnswer,
    now: number,
  ): Promise<boolean> {
    const k = prKey(pr.repository.id, pr.pullRequestId);
    const d = this.details.get(k);
    if (!d || now - d.threadsAt < THREADS_TTL_MS) return false;
    try {
      const threads = await withFeature(FEATURE, () =>
        this.deps.threads(connection.org, pr.repository.id, pr.pullRequestId),
      );
      this.details.set(k, { ...d, threadsAt: now, value: { ...d.value, threads } });
      return true;
    } catch {
      return false; // Kept as it was.
    }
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
