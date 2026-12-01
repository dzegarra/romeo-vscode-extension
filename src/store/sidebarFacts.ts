import type { MyWorkList, WorkItemCard } from "../core/myWork/model";
import { reviewedRecently } from "../core/reviews/history";
import { isWaitingForMe, reviewFacts, votedWaitForAuthor } from "../core/reviews/reviews";
import {
  NO_BRANCH_FACTS,
  NO_PULL_REQUEST_FACTS,
  NO_REVIEW_FACTS,
  type PullRequestFacts,
} from "../core/sidebar/inputs";
import type { GitWindowState } from "../vscode/gitState";
import type { BranchStore } from "./branchStore";
import type { PullRequestStore } from "./pullRequestStore";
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
}

export interface SidebarFactsDeps {
  prs: Pick<
    PullRequestStore,
    | "refresh"
    | "rereadStaleThreads"
    | "value"
    | "active"
    | "factOf"
    | "factOfAnswer"
    | "reviewInputs"
    | "reviewedClosed"
  > &
    Partial<Pick<PullRequestStore, "watch">>;
  branches: Pick<BranchStore, "update">;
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
    this.running = (async () => {
      do {
        this.again = false;
        const asked = this.asked;
        this.asked = false;
        await this.cycle(asked);
      } while (this.again);
    })().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  /** The window's branch changed: the branch facts only (refs come from their cache). */
  async gitChanged(): Promise<void> {
    const ctx = this.deps.context();
    if (!ctx || !this.deps.visible()) return;
    const { sidebar } = this.deps;
    const mine = (this.lastMine ?? NO_PULL_REQUEST_FACTS).mine;
    sidebar.setBranchFacts(await this.deps.branches.update({ ...ctx, mine }));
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
    if (!(await this.deps.prs.rereadStaleThreads())) return;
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
    this.lastMine = { mine: prFacts.mine };
    this.publishPullRequests(ctx, prFacts);
    sidebar.setBranchFacts(await this.deps.branches.update({ ...ctx, mine: prFacts.mine }));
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
    sidebar.setReviewFacts({
      waiting,
      reviewed: reviewedRecently({
        active: prs.active,
        closed: prs.reviewedClosed,
        meId: ctx.meId,
        now: (this.deps.now ?? Date.now)(),
        waitingKeys: new Set(
          waiting.status === "known" ? waiting.value.map((r) => r.pr.key.toLowerCase()) : [],
        ),
        factOf: (pr) => prs.factOfAnswer(pr),
      }),
    });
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
