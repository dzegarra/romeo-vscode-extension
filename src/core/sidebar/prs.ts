import type {
  PullRequestCardModel,
  PullRequestSectionModel,
  PullRequestTone,
  SidebarViewModel,
} from "../../webview/protocol";
import { buildPullRequestCard, prHereKind } from "../cards/pullRequestCard";
import { prNotes, type PrNotes, type PrNoteSource } from "../pullRequests/notes";
import { voteKind, votedText } from "../reviews/vote";
import { countLate, reviewClock, splitOptional, type ReviewUrgency } from "../reviews/clock";
import { workingDaysWaited } from "../reviews/waiting";
import { autoCompleteNote } from "../reviews/reviewNotes";
import type {
  Known,
  PullRequestFact,
  PullRequestFacts,
  ReviewedFact,
  ReviewFact,
  ReviewFacts,
  BranchFacts,
} from "./inputs";

// The pull request cards of the sidebar (010 FR-012): the PRs tab's two sections and the PR
// entries of the Now queue. The tone is only a reading of 008's status, never a convention.

/**
 * The default of `romeo-azdo.reviews.overdueAfterDays`: working days a review may wait before it reads as
 * overdue. Each user sets their own (Azure DevOps has no such setting); 0 turns it off.
 */
export const REVIEW_OVERDUE_DAYS = 2;

const TONES: Record<string, PullRequestTone> = {
  conflicts: "yourMove",
  changesRequested: "yourMove",
  draft: "inFlight",
  approvals: "inFlight",
  policy: "inFlight",
  autoComplete: "auto",
  ready: "ready",
  completed: "done",
  abandoned: "done",
};

export function toneOf(pr: Pick<PullRequestFact, "statusId" | "ci">): PullRequestTone {
  if (pr.statusId === "ci")
    return pr.ci === "failed" || pr.ci === "partial" ? "yourMove" : "inFlight";
  return TONES[pr.statusId] ?? "inFlight";
}

/** Who the cards are for and when: the reviewers' "You" and the age (018 FR-005). */
export interface CardClock {
  meId: string;
  /** Epoch ms. */
  now: number;
  /** Where the branches are checked out, for the "here" mark of a card (019b FR-005). */
  branches?: Pick<BranchFacts, "current" | "worktrees">;
  /** What the host holds for the behind and Retarget notes of my PRs (020 story 2); absent: none. */
  notes?: PrNoteSource;
}

/** The card's input from the clock: who, when, and where the PR's branch is checked out. */
function cardClock(pr: PullRequestFact, clock: CardClock) {
  const { branches, notes: _notes, ...rest } = clock;
  const hereKind = branches ? prHereKind(pr, branches) : undefined;
  return { ...rest, ...(hereKind ? { hereKind } : {}) };
}

export function prCard(
  pr: PullRequestFact,
  clock: CardClock,
  notes: PrNotes = {},
): PullRequestCardModel {
  return {
    card: buildPullRequestCard({ pr, role: "mine", ...cardClock(pr, clock) }),
    key: pr.key,
    id: pr.id,
    repoName: pr.repoName,
    title: pr.title,
    statusId: pr.statusId,
    statusLabel: pr.statusLabel,
    tone: toneOf(pr),
    mine: pr.mine,
    ...(pr.author ? { author: pr.author } : {}),
    ...(pr.personKey ? { personKey: pr.personKey } : {}),
    isDraft: pr.isDraft,
    completed: pr.status === "completed",
    ...(pr.autoComplete ? { autoComplete: true as const } : {}),
    ...(pr.ci === "failed" ? { ciFailed: true as const } : {}),
    workItemIds: pr.workItemIds,
    ...(pr.mine && pr.next ? { next: pr.next } : {}),
    ...(notes.behind ? { behind: notes.behind } : {}),
    ...(notes.retarget ? { retarget: notes.retarget } : {}),
  };
}

export interface PrContext extends CardClock {
  today: string;
  /** The team's working days (003), for the waiting time (009 FR-003). */
  workingDays: readonly string[];
  /** Working days after which a review is overdue; 0: never. */
  overdueAfterDays: number;
  /** Show the optional reviews too (020 FR-005); absent: required only. */
  includeOptional?: boolean;
  /**
   * The linked work items to verify (020 FR-008): the ids among them of a requirement or bug type,
   * as far as their types are held. Absent: none.
   */
  verifyOf?: (ids: readonly number[]) => number[];
}

/** The notes of a review card (020 story 4); undefined when there is none. */
function reviewNotesOf(pr: PullRequestFact): PullRequestCardModel["reviewNotes"] {
  const notes: NonNullable<PullRequestCardModel["reviewNotes"]> = {
    ...(pr.review?.approvalCompletes ? { completes: true as const } : {}),
    ...(pr.review?.myComments
      ? { myComments: { open: pr.review.myComments.open, replied: pr.review.myComments.answered } }
      : {}),
    ...(autoCompleteNote(pr) ? { autoComplete: true as const } : {}),
  };
  return Object.keys(notes).length ? notes : undefined;
}

export function reviewCard(r: ReviewFact, ctx: PrContext): PullRequestCardModel {
  const waitedDays = workingDaysWaited(r.publishedAt, ctx.today, ctx.workingDays);
  const clock = reviewClock({
    publishedAt: r.publishedAt,
    required: r.required,
    ci: r.pr.ci,
    now: ctx.now,
    overdueAfterDays: ctx.overdueAfterDays,
    workingDays: ctx.workingDays,
  });
  const reviewNotes = reviewNotesOf(r.pr);
  const verify = ctx.verifyOf?.(r.pr.workItemIds) ?? [];
  return {
    ...prCard(r.pr, ctx),
    card: buildPullRequestCard({
      pr: r.pr,
      role: "review",
      required: r.required,
      ...cardClock(r.pr, ctx),
    }),
    required: r.required,
    waitedDays,
    // Only a required review is late (020 FR-006); a PR whose CI runs has no clock.
    overdue: clock?.tone === "overdue",
    ...(clock ? { clock } : {}),
    ...(r.updatedSinceVote ? { updatedSinceVote: true } : {}),
    ...(reviewNotes ? { reviewNotes } : {}),
    ...(verify.length ? { verify } : {}),
  };
}

/** A card of "Reviewed recently": the PR with my vote said after the fact (009 story 3). */
export function reviewedCard(r: ReviewedFact, clock: CardClock): PullRequestCardModel {
  const label = votedText(r.vote);
  const kind = voteKind(r.vote);
  return {
    ...prCard(r.pr, clock),
    card: buildPullRequestCard({
      pr: r.pr,
      role: "reviewed",
      myVote: r.vote,
      ...cardClock(r.pr, clock),
    }),
    ...(label !== undefined && kind !== undefined ? { vote: { label, kind } } : {}),
  };
}

/** The groups of "My pull requests" (020 FR-014): a fixed order, no sort control. */
function mineGroup(card: PullRequestCardModel): number {
  if (card.completed) return 3;
  // A draft's Next ("Publish the draft") is not an alarm: drafts stay last.
  if (card.isDraft) return 2;
  if (card.next || card.behind || card.ciFailed) return 0;
  return 1;
}

/**
 * My pull requests: need attention (Next, behind, failed CI), then waiting for approval (ready
 * ones too), then drafts, each oldest first; completed ones last, the latest closed first.
 */
export function mineCards(
  prs: readonly PullRequestFact[],
  clock: CardClock,
): PullRequestCardModel[] {
  return prs
    .filter((p) => p.status !== "abandoned")
    .map((p) => ({
      p,
      card: prCard(p, clock, clock.notes ? prNotes(p, prs, clock.notes) : {}),
    }))
    .sort(
      (a, b) =>
        mineGroup(a.card) - mineGroup(b.card) ||
        (a.card.completed
          ? (b.p.closedAt ?? "").localeCompare(a.p.closedAt ?? "") || b.p.id - a.p.id
          : a.p.id - b.p.id),
    )
    .map((x) => x.card);
}

const section = <T>(
  source: Known<T>,
  failed: string,
  build: (value: T) => PullRequestSectionModel,
): PullRequestSectionModel | { failed: string } | { unknown: true } =>
  source.status === "known"
    ? build(source.value)
    : source.status === "failed"
      ? { failed }
      : { unknown: true };

/** Folded at the end of the tab; absent while unknown, failed or empty (constitution II). */
function reviewedSection(
  reviews: ReviewFacts,
  clock: CardClock,
): PullRequestSectionModel | undefined {
  const r = reviews.reviewed;
  if (r?.status !== "known" || r.value.length === 0) return undefined;
  return {
    title: "Reviewed recently",
    cards: r.value
      .slice()
      .sort((a, b) => b.at.localeCompare(a.at) || b.pr.id - a.pr.id)
      .map((r) => reviewedCard(r, clock)),
  };
}

const URGENCY: Record<NonNullable<PullRequestCardModel["clock"]>["tone"], ReviewUrgency> = {
  fresh: "fresh",
  soon: "dueSoon",
  overdue: "overdue",
};

/** The reviews box (020 FR-005, FR-006): required first, then optional (when shown), each oldest first. */
function reviewsSection(waiting: readonly ReviewFact[], ctx: PrContext): PullRequestSectionModel {
  const { shown, hiddenOptional } = splitOptional(waiting, ctx.includeOptional ?? false);
  const cards = shown
    .slice()
    .sort(
      (a, b) =>
        Number(b.required) - Number(a.required) ||
        a.publishedAt.localeCompare(b.publishedAt) ||
        a.order - b.order,
    )
    .map((r) => reviewCard(r, ctx));
  const late = countLate(
    cards.map((c) => ({
      required: c.required === true,
      ...(c.clock ? { urgency: URGENCY[c.clock.tone] } : {}),
    })),
  );
  return {
    title: "Waiting for your review",
    cards,
    ...(late.overdue ? { overdue: late.overdue } : {}),
    ...(late.dueSoon ? { dueSoon: late.dueSoon } : {}),
    ...(hiddenOptional ? { hiddenOptional } : {}),
  };
}

export function prsTab(
  reviews: ReviewFacts,
  pullRequests: Pick<PullRequestFacts, "mine">,
  ctx: PrContext,
): NonNullable<SidebarViewModel["prs"]> {
  const reviewed = reviewedSection(reviews, ctx);
  return {
    reviews: section(reviews.waiting, "Couldn't load reviews", (v) => reviewsSection(v, ctx)),
    mine: section(pullRequests.mine, "Couldn't load your pull requests", (v) => ({
      title: "My pull requests",
      cards: mineCards(v, ctx),
    })),
    ...(reviewed ? { reviewed } : {}),
  };
}
