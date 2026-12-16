// The model of the pull request card (018 FR-005). Ported from the old project's
// pullRequests/pullRequestCard.ts (cardReviewers, the vote words, the tone of the author's card, the age)
// over the facts of 008/009: the chip from core/cards/prChip, the six stations from core/track. Dropped, as
// the plan says: the team-rule notes, the "you" verb (the review clock is core/reviews/clock). Pure: no
// "vscode", no React.

import type { BranchFacts, PullRequestFact, PullRequestReviewer } from "../sidebar/inputs";
import { pullRequestStations } from "../track/track";
import {
  requiredFirst,
  type CardPerson,
  type CardReviewer,
  type CardShell,
  type CardVote,
  type HereKind,
  type PullRequestCardModel,
  type PullRequestCardRole,
} from "./models";
import { coverageLevel, type CoverageThresholds } from "./coverage";
import { prChipOf } from "./prChip";
import { prCautions } from "../rules/cautions";
import { untilText } from "../rules/snooze";

/** The vote of Azure DevOps as the ring draws it: 10 approved, 5 suggestions, 0 none, -5 wait, -10 rejected. */
export function cardVote(vote: number): CardVote {
  if (vote >= 10) return "approved";
  if (vote > 0) return "suggestions";
  if (vote === 0) return "none";
  return vote <= -10 ? "rejected" : "wait";
}

const VOTE_WORDS: Record<CardVote, string> = {
  approved: "approved",
  declined: "declined",
  none: "no vote yet",
  rejected: "rejected",
  suggestions: "approved with suggestions",
  wait: "waits for the author",
};

/** What the tip says of a vote: "has not voted" for others, "have not voted" for the user. */
export function voteWords(vote: CardVote, you: boolean): string {
  if (vote === "none") return you ? "have not voted" : "has not voted";
  if (vote === "wait" && you) return "wait for the author";
  return VOTE_WORDS[vote];
}

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const HOURS_PER_DAY = 24;

/** "25 min", "5 h", "1 d 2 h". */
export function formatAge(milliseconds: number): string {
  const ms = Math.max(0, milliseconds);
  if (ms < MS_PER_HOUR) return `${Math.floor(ms / MS_PER_MINUTE)} min`;
  const hours = Math.floor(ms / MS_PER_HOUR);
  return hours < HOURS_PER_DAY
    ? `${hours} h`
    : `${Math.floor(hours / HOURS_PER_DAY)} d ${hours % HOURS_PER_DAY} h`;
}

/** One reviewer: the user is "You"; the tip follows the board: the vote, then the role ("User 4 rejected · required"). */
function reviewerOf(r: PullRequestReviewer, meId: string): CardReviewer {
  const you = r.id === meId;
  const name = you ? "You" : r.displayName;
  const vote = cardVote(r.vote);
  return {
    name,
    ...(r.personKey ? { person: r.personKey } : {}),
    vote,
    required: r.isRequired,
    you,
    tip: `${name} ${voteWords(vote, you)} · ${r.isRequired ? "required" : "optional"}`,
  };
}

/** The reviewers of a PR card: people only (the fact left the groups out), required first. */
export function cardReviewers(
  reviewers: readonly PullRequestReviewer[] | undefined,
  meId: string,
): CardReviewer[] {
  return requiredFirst((reviewers ?? []).map((r) => reviewerOf(r, meId)));
}

const HEADS = "refs/heads/";
const branchName = (b: string) => (b.startsWith(HEADS) ? b.slice(HEADS.length) : b);

/**
 * Where the PR's source branch is checked out (018 FR-005, 019b story 2): "current" in this window, "worktree"
 * in another worktree of the open repository. Same repository and same branch; facts not read: no mark.
 */
export function prHereKind(
  pr: Pick<PullRequestFact, "repoId" | "sourceBranch">,
  branches: Pick<BranchFacts, "current" | "worktrees">,
): HereKind | undefined {
  const same = (b: { repoId: string; branch: string }) =>
    b.repoId.toLowerCase() === pr.repoId.toLowerCase() &&
    branchName(b.branch) === branchName(pr.sourceBranch);
  const { current, worktrees } = branches;
  if (current.status === "known" && current.value && same(current.value)) return "current";
  if (worktrees.status === "known" && worktrees.value.some(same)) return "worktree";
  return undefined;
}

export interface PullRequestCardInput {
  pr: PullRequestFact;
  role: PullRequestCardRole;
  meId: string;
  /** Milliseconds since the epoch, for the age. */
  now: number;
  /** review: the user's review is required, else optional. */
  required?: boolean;
  /** reviewed: the vote of the user (API-PR-2). */
  myVote?: number;
  /** Where the PR's branch is checked out. */
  hereKind?: HereKind;
  /** The repository open in VS Code; a PR of another one names its repository (021 FR-006). Absent: none open, never foreign. */
  localRepoId?: string;
  /** 021 FR-007: the user's coverage thresholds; absent: none, no colour. */
  coverageThresholds?: CoverageThresholds;
  /** 025 FR-006: the caution limits (0 off) and the team's working days for the age; absent: no caution. */
  cautions?: { maxOpenDays: number; maxFilesChanged: number; workingDays: readonly string[] };
  url?: string;
  /** The most urgent card of the view. */
  current?: boolean;
  /** 054: the locale of the snoozed chip's "until …"; absent: the runtime's. */
  locale?: string;
}

/** The tone of the author's card: amber the user's move, green ready, neutral a draft, else blue; a completed one has the green frame. */
function authorTone(pr: PullRequestFact, yourMove: boolean): Pick<CardShell, "completed" | "tone"> {
  if (pr.status === "completed") return { tone: "neutral", completed: true };
  if (yourMove) return { tone: "amber" };
  if (pr.isDraft) return { tone: "neutral" };
  return { tone: pr.statusId === "ready" ? "green" : "blue" };
}

const person = (pr: PullRequestFact): CardPerson => ({
  name: pr.author ?? "Someone",
  ...(pr.personKey ? { person: pr.personKey } : {}),
});

/** The old rule (OLD isOtherRepository): foreign only when a repository is open and it is another one. */
export function isOtherRepository(prRepoId: string, localRepoId: string | undefined): boolean {
  return !!localRepoId && prRepoId.toLowerCase() !== localRepoId.toLowerCase();
}

const timeOf = (iso: string | undefined): number | undefined => {
  const t = iso === undefined ? NaN : Date.parse(iso);
  return Number.isNaN(t) ? undefined : t;
};

/** mine, still open: the age since it was published; absent once merged (the card says it is done) or when not known. */
function ageOf(input: PullRequestCardInput): string | undefined {
  const { pr, role, now } = input;
  if (role !== "mine" || pr.status !== "active") return undefined;
  const since = timeOf(pr.publishedAt);
  return since === undefined ? undefined : formatAge(now - since);
}

export function buildPullRequestCard(input: PullRequestCardInput): PullRequestCardModel {
  const { pr, role, meId } = input;
  const stations = pullRequestStations(pr);
  const yourMove = stations.some((s) => s.state === "yourMove");
  const merged = pr.status === "completed";
  const myVote = input.myVote === undefined ? undefined : cardVote(input.myVote);
  const reviewers = cardReviewers(pr.reviewers, meId);
  // Reviewed: the facts may not list the user among the reviewers; the card still shows their vote.
  const withYou =
    role === "reviewed" && myVote && !reviewers.some((r) => r.you)
      ? requiredFirst([
          ...reviewers,
          {
            name: "You",
            vote: myVote,
            required: false,
            you: true,
            tip: `You ${voteWords(myVote, true)} · optional`,
          },
        ])
      : reviewers;
  const shell: Pick<CardShell, "completed" | "tone"> =
    role === "mine"
      ? authorTone(pr, yourMove)
      : role === "reviewed"
        ? { tone: "neutral", ...(merged ? { completed: true } : {}) }
        : { tone: input.required ? "amber" : "blue", ...(merged ? { completed: true } : {}) };
  const age = ageOf(input);
  const openedAt =
    pr.status === "active" && timeOf(pr.publishedAt) !== undefined ? pr.publishedAt : undefined;
  const workItem = pr.workItemIds.at(0);
  const cautions = input.cautions
    ? prCautions({
        status: pr.status,
        isDraft: pr.isDraft,
        mine: role === "mine",
        ...(pr.publishedAt ? { publishedAt: pr.publishedAt } : {}),
        ...(pr.size ? { size: pr.size } : {}),
        now: input.now,
        ...input.cautions,
      })
    : [];
  const warnings = role === "mine" ? (pr.rules?.warnings ?? []) : [];
  const note = role === "mine" ? undefined : pr.rules?.reviewerNote;
  // 054: the snoozed warnings (mine) or note lines (others), soonest end first.
  const snoozed = (pr.status === "active" ? (pr.rules?.snoozed ?? []) : []).map((z) => ({
    message: z.text,
    until: untilText(z.end, input.now, input.locale),
  }));
  return {
    key: pr.key,
    ...(workItem !== undefined ? { workItem } : {}),
    ...shell,
    ...(merged && pr.closedAt ? { finishedAt: pr.closedAt } : {}),
    ...(input.current ? { current: true } : {}),
    role,
    ...(input.hereKind ? { hereKind: input.hereKind } : {}),
    ...(isOtherRepository(pr.repoId, input.localRepoId) ? { repo: pr.repoName } : {}),
    id: pr.id,
    title: pr.title,
    draft: pr.isDraft,
    merged,
    chip: prChipOf(pr) ?? "inReview",
    workItems: [...pr.workItemIds],
    ...(input.url ? { url: input.url } : {}),
    ...(age ? { age } : {}),
    ...(openedAt ? { openedAt } : {}),
    ...(pr.size ? { size: pr.size } : {}),
    ...(pr.tests ? { tests: pr.tests } : {}),
    ...(pr.coverage
      ? {
          coverage: {
            pct: pr.coverage.pct,
            level: coverageLevel(pr.coverage.pct, input.coverageThresholds ?? {}),
          },
        }
      : {}),
    ...(pr.failure ? { failure: pr.failure } : {}),
    ...(role !== "mine" ? { author: person(pr) } : {}),
    ...(role === "review" ? { required: input.required === true } : {}),
    ...(role === "reviewed" && myVote ? { myVote } : {}),
    reviewers: withYou,
    // The fact cannot tell 0 from "threads never read": silent unless there are some (constitution II).
    ...(pr.unresolvedComments > 0 ? { unresolvedComments: pr.unresolvedComments } : {}),
    ...(warnings.length ? { warnings } : {}),
    ...(cautions.length ? { cautions } : {}),
    ...(note?.length ? { reviewerNote: note.map((n) => n.text) } : {}),
    ...(snoozed.length ? { snoozed } : {}),
    stations,
  };
}
