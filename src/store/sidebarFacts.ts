import type { MyWorkList, WorkItemCard } from "../core/myWork/model";
import { reviewedRecently } from "../core/reviews/history";
import { isWaitingForMe, reviewFacts, votedWaitForAuthor } from "../core/reviews/reviews";
import {
  NO_BRANCH_FACTS,
  NO_PULL_REQUEST_FACTS,
  NO_REVIEW_FACTS,
  type BranchRef,
  type PullRequestFact,
  type PullRequestFacts,
} from "../core/sidebar/inputs";
import type { GitWindowState } from "../vscode/gitState";
import type { BranchStore } from "./branchStore";
import type { LinkedItemsStore } from "./linkedItemsStore";
import type { PullRequestStore, PullRequestStoreInput } from "./pullRequestStore";
import type { SidebarStore } from "./sidebarStore";

// The facts of 007–009 for the sidebar (010 T041): refreshed when the list changes, when the
// sidebar becomes visible, and every 120 s while it stays visible (006's default interval);
// nothing while it is hidden (FR-011, 006/FR-006). Tabs are the page's own state: a tab switch
// sends only the tab (`prsTabVisible` of the context, 018 FR-009); showing the PRs tab re-reads only
// the stale threads (prsTabShown), never a cycle.

export const POLL_MS = 120_000;

export interface FactsContext {
  connection: { org: string; project: string; projectId: string };
  meId: string;
  cards: readonly Pick<WorkItemCard, "id" | "branchRefs" | "pullRequestRefs">[];
  git: GitWindowState;
  /** The PRs tab is the drawn one: the store re-reads the threads after their TTL (018 FR-009). */
  prsTabVisible?: boolean;
  /** Read the threads of my completed PRs shown (020 FR-011, FR-012), once each; default false. */
  readCompletedThreads?: boolean;
  /** With readCompletedThreads: only those closed within this many ms (the Completed period). */
  completedThreadsWithinMs?: number;
  /** 025: the PR rules and the level of a linked item (PullRequestStoreInput.rules). */
  rules?: PullRequestStoreInput["rules"];
}

export interface SidebarFactsDeps {
  prs: Pick<
    PullRequestStore,
    | "refresh"
    | "rereadStale"
    | "value"
    | "active"
    | "factOf"
    | "factOfAnswer"
    | "reviewInputs"
    | "reviewedClosed"
  > &
    Partial<Pick<PullRequestStore, "watch" | "recomputeRules">>;
  branches: Pick<BranchStore, "update" | "forgetFailedRefs">;
  /** The work items the PRs link to that the list does not hold: read once per load (canvas v208). */
  linked?: Pick<LinkedItemsStore, "readUpFront">;
  sidebar: Pick<SidebarStore, "setPullRequestFacts" | "setReviewFacts" | "setBranchFacts">;
  /** For the age of the history. */
  now?: () => number;
  /** What the facts are about now; undefined when not connected. */
  context: () => FactsContext | undefined;
  visible: () => boolean;
  /** A repeating timer (setInterval in the extension, a fake in tests). */
  every: (fn: () => void, ms: number) => { dispose(): void };
}

export class SidebarFacts {
  private timer: { dispose(): void } | undefined;
  private running: Promise<void> | undefined;
  private again = false;
  private asked = false;

  constructor(private readonly deps: SidebarFactsDeps) {
    // 009's PRs get their details read with 008's, in the same cycle: those waiting for me, and
    // those where my vote is -5 (their threads say when I voted; scenario 4).
    deps.prs.watch?.((pr, me) => isWaitingForMe(pr, me) || votedWaitForAuthor(pr, me));
  }

  /**
   * Reads 008 (and so 009), then 007. Runs one at a time; a call during a run runs once after.
   * `asked` (the details panel's Reload): the next cycle reads even while the sidebar is hidden.
   */
  refresh(options: { asked?: boolean } = {}): Promise<void> {
    if (options.asked) this.asked = true;
    if (this.running) {
      this.again = true;
      return this.running;
    }
    return this.run();
  }

  /**
   * The one run loop: `first` (a retry) or a cycle, then one full cycle for every call that came
   * during it. A retry that rejects does not stop the cycle that waits (its caller swallows it).
   * `firstEnded` is called when `first` ended and, with no call waiting, the loop is already free:
   * a caller that hears it may start the next retry at once.
   */
  private run(first?: () => Promise<void>, firstEnded?: () => void): Promise<void> {
    let loop: Promise<void> | undefined;
    loop = (async () => {
      let step = first;
      do {
        this.again = false;
        if (step) {
          await step().catch(() => undefined);
          step = undefined;
          if (!this.again && this.running === loop) this.running = undefined;
          firstEnded?.();
        } else {
          const asked = this.asked;
          this.asked = false;
          await this.cycle(asked);
        }
      } while (this.again);
    })().finally(() => {
      if (this.running === loop) this.running = undefined;
    });
    this.running = loop;
    return loop;
  }

  /** The context of a read is still the one the sidebar shows (project, user): else its answer is dropped. */
  private same(ctx: FactsContext): FactsContext | undefined {
    const now = this.deps.context();
    return now &&
      now.connection.org === ctx.connection.org &&
      now.connection.project === ctx.connection.project &&
      now.connection.projectId === ctx.connection.projectId &&
      now.meId === ctx.meId
      ? now
      : undefined;
  }

  private branchSeq = 0;
  /** Branch facts: the latest read started wins; an answer of another context is dropped. */
  private async publishBranches(ctx: FactsContext, mine: PullRequestFacts["mine"]): Promise<void> {
    const seq = ++this.branchSeq;
    const prBranches = this.prBranches(mine);
    const facts = await this.deps.branches.update({ ...ctx, mine, prBranches });
    if (seq !== this.branchSeq || !this.same(ctx)) return;
    this.deps.sidebar.setBranchFacts(facts);
  }

  /** Source branches of my active PRs and of the reviews drawn (waiting, reviewed): for Check out. */
  private prBranches(mine: PullRequestFacts["mine"]): BranchRef[] {
    const prs: PullRequestFact[] = [
      ...(mine.status === "known" ? mine.value : []),
      ...(this.lastReviewPrs ?? []),
    ];
    return prs
      .filter((p) => p.status === "active")
      .map((p) => ({ repoId: p.repoId, branch: p.sourceBranch }));
  }

  private lastReviewPrs: PullRequestFact[] | undefined;

  /** The window's branch changed: the branch facts only (refs come from their cache). */
  async gitChanged(): Promise<void> {
    const ctx = this.deps.context();
    if (!ctx || !this.deps.visible()) return;
    await this.publishBranches(ctx, (this.lastMine ?? NO_PULL_REQUEST_FACTS).mine);
  }

  /**
   * Retry of a failed source (019 FR-011), on click, never on a timer. Branches: the branch facts
   * only, with the refused repositories asked again. Reviews and pull requests share the PR store's
   * read: its lists, then the details it does not hold (requests pinned in myWorkStore.test.ts).
   * Nothing starts while a read runs (it resolves at once). Resolves when ITS read ends and its
   * facts are published, not after a cycle queued behind it. Never rejects.
   */
  retry(source: "reviews" | "pullRequests" | "branches"): Promise<void> {
    if (this.running) return Promise.resolve();
    let ended!: () => void;
    const own = new Promise<void>((resolve) => (ended = resolve));
    this.run(() => this.retryRead(source), ended).catch(() => undefined);
    return own;
  }

  private async retryRead(source: "reviews" | "pullRequests" | "branches"): Promise<void> {
    const ctx = this.deps.context();
    if (!ctx || !this.deps.visible()) return;
    if (source === "branches") {
      // Only here: a cycle or a git change keeps the 10 minutes of a refused repository.
      this.deps.branches.forgetFailedRefs();
      await this.publishBranches(ctx, (this.lastMine ?? NO_PULL_REQUEST_FACTS).mine);
      return;
    }
    const prFacts = await this.deps.prs.refresh(ctx);
    if (!this.same(ctx)) return;
    this.lastMine = { mine: prFacts.mine };
    this.publishPullRequests(ctx, prFacts);
  }

  /** Starts the poll when the sidebar is shown (and refreshes), stops it when hidden. */
  visibilityChanged(): void {
    if (this.deps.visible()) {
      this.timer ??= this.deps.every(() => void this.refresh(), POLL_MS);
      void this.refresh();
    } else {
      this.timer?.dispose();
      this.timer = undefined;
    }
  }

  /** The PRs tab became shown: only the threads past their TTL, then the PR and review facts. */
  async prsTabShown(): Promise<void> {
    const ctx = this.deps.context();
    if (!ctx || !this.deps.visible() || this.running) return;
    if (!(await this.deps.prs.rereadStale())) return;
    if (!this.same(ctx)) return;
    this.publishPullRequests(ctx, this.deps.prs.value);
  }

  /** 025: the PR rules changed: the held facts judged again and published, no request (SC-003). */
  rulesChanged(): void {
    const ctx = this.deps.context();
    if (!ctx || !this.deps.visible() || this.running) return;
    if (!this.deps.prs.recomputeRules?.(ctx.rules)) return;
    this.publishPullRequests(ctx, this.deps.prs.value);
  }

  private lastMine: { mine: (typeof NO_PULL_REQUEST_FACTS)["mine"] } | undefined;

  private async cycle(asked: boolean): Promise<void> {
    const { sidebar } = this.deps;
    const ctx = this.deps.context();
    if (!ctx) {
      sidebar.setPullRequestFacts(NO_PULL_REQUEST_FACTS);
      sidebar.setReviewFacts(NO_REVIEW_FACTS);
      sidebar.setBranchFacts(NO_BRANCH_FACTS);
      return;
    }
    if (!asked && !this.deps.visible()) return;
    const prFacts = await this.deps.prs.refresh(ctx);
    // Another project or user now: the next refresh covers it.
    if (!this.same(ctx)) return;
    this.lastMine = { mine: prFacts.mine };
    this.publishPullRequests(ctx, prFacts);
    await this.publishBranches(ctx, prFacts.mine);
    await this.readLinked(ctx, prFacts);
  }

  /** The linked work items no card holds: one batch for the ids not read yet, after the PR facts are drawn. */
  private async readLinked(ctx: FactsContext, prFacts: PullRequestFacts): Promise<void> {
    if (!this.deps.linked) return;
    const prs = [
      ...(prFacts.mine.status === "known" ? prFacts.mine.value : []),
      ...(prFacts.linked.status === "known" ? Object.values(prFacts.linked.value) : []),
      ...(this.lastReviewPrs ?? []),
    ];
    const ids = prs.flatMap((p) => p.workItemIds);
    await this.deps.linked.readUpFront(
      ctx.connection.org,
      ids,
      new Set(ctx.cards.map((c) => c.id)),
    );
  }

  private publishPullRequests(ctx: FactsContext, prFacts: PullRequestFacts): void {
    const { sidebar, prs } = this.deps;
    sidebar.setPullRequestFacts(prFacts);
    const waiting = reviewFacts(
      prs.active,
      ctx.meId,
      (k) => prs.factOf(k),
      (k) => prs.reviewInputs(k),
    );
    const reviewed = reviewedRecently({
      active: prs.active,
      closed: prs.reviewedClosed,
      meId: ctx.meId,
      now: (this.deps.now ?? Date.now)(),
      waitingKeys: new Set(
        waiting.status === "known" ? waiting.value.map((r) => r.pr.key.toLowerCase()) : [],
      ),
      factOf: (pr) => prs.factOfAnswer(pr),
    });
    sidebar.setReviewFacts({ waiting, reviewed });
    const held = [
      ...(waiting.status === "known" ? waiting.value.map((r) => r.pr) : []),
      ...(reviewed.status === "known" ? reviewed.value.map((r) => r.pr) : []),
    ];
    this.lastReviewPrs = held;
  }

  dispose(): void {
    this.timer?.dispose();
  }
}

/** Every card of the list: open and closed, of each group and its "Other items". */
export const allCards = (list: MyWorkList): WorkItemCard[] =>
  list.groups.flatMap((g) => [
    ...g.cards.open,
    ...g.cards.closed,
    ...g.other.open,
    ...g.other.closed,
  ]);
