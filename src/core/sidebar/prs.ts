import type {
  EventNote,
  PrPhasesModel,
  PullRequestCardModel,
  PullRequestSectionModel,
  PullRequestTone,
  SidebarViewModel,
} from "../../webview/protocol";
import type { RunModel } from "../ci/pipelines";
import { prRunFoot } from "../ci/runFoot";
import type { CoverageThresholds } from "../cards/coverage";
import {
  buildPullRequestCard,
  prHereKind,
  type PullRequestCardInput,
} from "../cards/pullRequestCard";
import { isCardEvent, type PrSignals } from "../pullRequests/events";
import { prNotes, type PrNotes, type PrNoteSource } from "../pullRequests/notes";
import { pullRequestPhases, phasesModel } from "../pullRequests/phases";
import type { PullRequestThread } from "../answers";
import { periodWindowMs, type CompletedPeriod, type ReviewedPeriod } from "./prOptions";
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
  /** 021 FR-007: the user's coverage thresholds; absent: none, no colour. */
  coverageThresholds?: CoverageThresholds;
  /** 054: the locale of the snoozed chip's "until …"; absent: the runtime's. */
  locale?: string;
  /** 025 FR-006: the age and size limits of the PR rules (0 off) and the working days; absent: no caution. */
  cautions?: PullRequestCardInput["cautions"];
  /** 024 PRCARD-8: the CI runs of a PR, by its id (PrRunsStore.runsOf); absent: no run foot. */
  runsOf?: (prId: number) => readonly RunModel[];
  /** 052 FR-014: what changed on a PR (PrEventsStore.cardSignalsOf); absent: the events are not on. */
  events?: {
    of: (key: string) => PrSignals | undefined;
    /** False under `clearWhen` `nextRead`: the notes go at the next poll, no dismiss. */
    dismissible: boolean;
    /** FR-010: whether the PR counts in the badge (the alerts' routing); absent: any PR with a note. */
    counted?: (key: string) => boolean;
  };
}

/** The notes of a card (052 FR-014): the events, then the waiting states; undefined: none. */
export function eventsOf(key: string, clock: CardClock): PullRequestCardModel["events"] {
  const signals = clock.events?.of(key);
  if (!signals) return undefined;
  const notes: EventNote[] = [
    ...signals.events.filter(isCardEvent),
    ...signals.states.flatMap((kind): EventNote[] =>
      kind === "waitingForFeedback" || kind === "waitingForReviewers" ? [{ kind }] : [],
    ),
  ];
  return notes.length ? { notes, dismissible: clock.events?.dismissible ?? true } : undefined;
}

/** The card's input from the clock: who, when, and where the PR's branch is checked out. */
function cardClock(pr: PullRequestFact, clock: CardClock) {
  const { branches, notes: _notes, runsOf: _runsOf, events: _events, ...rest } = clock;
  const hereKind = branches ? prHereKind(pr, branches) : undefined;
  // The open repository, known from this window's branch (021 FR-006); not known: no PR is foreign.
  const local = branches?.current.status === "known" ? branches.current.value : null;
  return {
    ...rest,
    ...(hereKind ? { hereKind } : {}),
    ...(local ? { localRepoId: local.repoId } : {}),
  };
}

/** The run foot of a card (024 PRCARD-8); nothing without `runsOf` or a known run. */
function runFootOf(pr: PullRequestFact, clock: CardClock): Pick<PullRequestCardModel, "runFoot"> {
  const runs = clock.runsOf?.(pr.id) ?? [];
  if (!runs.length) return {};
  const foot = prRunFoot(runs, {
    now: clock.now,
    ...(clock.coverageThresholds ? { coverage: clock.coverageThresholds } : {}),
  });
  return Object.keys(foot).length ? { runFoot: foot } : {};
}

export function prCard(
  pr: PullRequestFact,
  clock: CardClock,
  notes: PrNotes = {},
): PullRequestCardModel {
  const events = eventsOf(pr.key, clock);
  return {
    card: buildPullRequestCard({ pr, role: "mine", ...cardClock(pr, clock) }),
    ...runFootOf(pr, clock),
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
    ...(events ? { events } : {}),
  };
}

export interface PrContext extends CardClock {
  today: string;
  /** The team's working days (003), for the waiting time (009 FR-003). */
  workingDays: readonly string[];
  /** Working days after which a review is overdue; 0: never. */
  overdueAfterDays: number;
  /** Working hours left or fewer that read as due soon (021 FR-009); absent: 6. */
  dueSoonHours?: number;
  /** Show the optional reviews too (020 FR-005); absent: required only. */
  includeOptional?: boolean;
  /**
   * The linked work items to verify (020 FR-008): the ids among them of a requirement or bug type,
   * as far as their types are held. Absent: none.
   */
  verifyOf?: (ids: readonly number[]) => number[];
  /** Completed PRs listed by `closedAt` (020 FR-009); absent: all the held ones. */
  completedPeriod?: CompletedPeriod;
  /** Reviewed PRs under "Reviewed · N" (020 FR-009, FR-015); absent: hidden. */
  reviewedPeriod?: ReviewedPeriod;
  /** Drafts of mine shown; absent: shown. */
  showDrafts?: boolean;
  /**
   * The threads of a completed PR (020 FR-011), read when its card is first unfolded; absent or
   * unread: no phases.
   */
  completedThreadsOf?: (key: string) => readonly PullRequestThread[] | undefined;
  /** The last read of those threads failed: the card draws its stations, not a skeleton. */
  completedThreadsFailed?: (key: string) => boolean;
}

/** The notes of a review card (020 story 4); undefined when there is none. */
function reviewNotesOf(pr: PullRequestFact): PullRequestCardModel["reviewNotes"] {
  const notes: NonNullable<PullRequestCardModel["reviewNotes"]> = {
    ...(pr.review?.approvalCompletes ? { completes: true as const } : {}),
    ...(pr.review?.myComments ? { myComments: { open: pr.review.myComments.open } } : {}),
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
    ...(ctx.dueSoonHours !== undefined ? { dueSoonHours: ctx.dueSoonHours } : {}),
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

/** Completed within the window before `now` (a window of 0 matches nothing). */
export function isCompletedWithin(pr: PullRequestFact, now: number, windowMs: number): boolean {
  return (
    windowMs > 0 &&
    pr.status === "completed" &&
    pr.closedAt !== undefined &&
    now - Date.parse(pr.closedAt) <= windowMs
  );
}

/**
 * The PRs I voted on that the Reviewed period lists, latest first: hidden, none; active, those
 * still open; else those whose date (`at`) is within the window. Unknown or failed: none.
 */
export function reviewedCards(reviews: ReviewFacts, ctx: PrContext): PullRequestCardModel[] {
  const r = reviews.reviewed;
  const period = ctx.reviewedPeriod ?? "hidden";
  if (r?.status !== "known" || period === "hidden") return [];
  const windowMs = periodWindowMs(period);
  return r.value
    .filter((x) =>
      period === "active" ? x.pr.status === "active" : ctx.now - Date.parse(x.at) <= windowMs,
    )
    .sort((a, b) => b.at.localeCompare(a.at) || b.pr.id - a.pr.id)
    .map((x) => withPhases(reviewedCard(x, ctx), x.pr, ctx));
}

const URGENCY: Record<NonNullable<PullRequestCardModel["clock"]>["tone"], ReviewUrgency> = {
  fresh: "fresh",
  soon: "dueSoon",
  overdue: "overdue",
};

/** The reviews box (020 FR-005, FR-006): required first, then optional (when shown), each oldest first. */
function reviewsSection(
  waiting: readonly ReviewFact[],
  ctx: PrContext,
  reviewed: readonly PullRequestCardModel[],
): PullRequestSectionModel {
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
    ...(reviewed.length ? { reviewed: [...reviewed] } : {}),
  };
}

/**
 * A merged card with its phases when its threads are held, else `phasesPending` while they are not
 * read yet (the page asks for them when the card is unfolded); a failed read leaves neither.
 */
function withPhases(
  card: PullRequestCardModel,
  pr: PullRequestFact,
  ctx: PrContext,
): PullRequestCardModel {
  if (pr.status !== "completed" || !ctx.completedThreadsOf) return card;
  const phases = phasesOf(pr, ctx);
  if (phases) return { ...card, phases };
  const unread = !ctx.completedThreadsOf(pr.key) && !ctx.completedThreadsFailed?.(pr.key);
  return unread && pr.createdAt && pr.closedAt ? { ...card, phasesPending: true } : card;
}

/** The phases of a completed PR, from the threads read once; absent while unread (FR-011). */
function phasesOf(pr: PullRequestFact, ctx: PrContext): PrPhasesModel | undefined {
  const threads = ctx.completedThreadsOf?.(pr.key);
  if (!threads || !pr.createdAt || !pr.closedAt) return undefined;
  const phases = pullRequestPhases(
    {
      creationDate: pr.createdAt,
      closedDate: pr.closedAt,
      isDraft: pr.isDraft,
      createdBy: pr.author ? { displayName: pr.author } : {},
      reviewers: (pr.reviewers ?? []).map((r) => ({
        displayName: r.displayName,
        isRequired: r.isRequired,
      })),
    },
    threads,
    ctx.workingDays,
  );
  return phases ? phasesModel(phases) : undefined;
}

/**
 * My pull requests with the options applied (020 FR-009): drafts when shown, completed ones by the
 * Completed period; what they hide is counted. Completed cards carry their phases when known.
 */
function mineSection(prs: readonly PullRequestFact[], ctx: PrContext): PullRequestSectionModel {
  const held = prs.filter((p) => p.status !== "abandoned");
  const windowMs =
    ctx.completedPeriod === undefined ? undefined : periodWindowMs(ctx.completedPeriod);
  const listed = held.filter(
    (p) =>
      p.status !== "completed" || windowMs === undefined || isCompletedWithin(p, ctx.now, windowMs),
  );
  const shown = listed.filter((p) => ctx.showDrafts !== false || !p.isDraft);
  const hiddenDrafts = listed.filter((p) => p.isDraft && !shown.includes(p)).length;
  const hiddenCompleted = held.filter(
    (p) => p.status === "completed" && !listed.includes(p),
  ).length;
  const byKey = new Map(shown.map((p) => [p.key, p]));
  const cards = mineCards(shown, ctx).map((c) => {
    const pr = c.completed ? byKey.get(c.key) : undefined;
    return pr ? withPhases(c, pr, ctx) : c;
  });
  return {
    title: "My pull requests",
    cards,
    ...(hiddenDrafts ? { hiddenDrafts } : {}),
    ...(hiddenCompleted ? { hiddenCompleted } : {}),
  };
}

export function prsTab(
  reviews: ReviewFacts,
  pullRequests: Pick<PullRequestFacts, "mine">,
  ctx: PrContext,
): NonNullable<SidebarViewModel["prs"]> {
  const reviewed = reviewedCards(reviews, ctx);
  const reviewsBox = section(reviews.waiting, "Couldn't load reviews", (v) =>
    reviewsSection(v, ctx, reviewed),
  );
  const mineBox = section(pullRequests.mine, "Couldn't load your pull requests", (v) =>
    mineSection(v, ctx),
  );
  return {
    reviews: reviewsBox,
    mine: mineBox,
    ...(ctx.events ? { eventCount: eventCount([reviewsBox, mineBox], ctx.events.counted) } : {}),
    ...(ctx.reviewedPeriod && ctx.completedPeriod
      ? {
          options: {
            includeOptional: ctx.includeOptional ?? false,
            reviewedPeriod: ctx.reviewedPeriod,
            completedPeriod: ctx.completedPeriod,
            showDrafts: ctx.showDrafts !== false,
          },
        }
      : {}),
  };
}

/** The PRs with a note in the boxes, each once (FR-010: one PR counts once). */
function eventCount(
  boxes: readonly (PullRequestSectionModel | { failed: string } | { unknown: true })[],
  counted?: (key: string) => boolean,
): number {
  const keys = new Set<string>();
  for (const box of boxes)
    if ("cards" in box)
      for (const c of box.cards) if (counted ? counted(c.key) : c.events) keys.add(c.key);
  return keys.size;
}
