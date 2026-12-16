import type { PolicyEvaluation, PullRequestAnswer, PullRequestThread } from "../answers";
import { answeredWaits } from "./answered";
import { BUILD_POLICY, MERGE_STRATEGY_POLICY, MIN_REVIEWERS_POLICY } from "./status";

// Next (020 FR-001): what stands between my PR and its merge, in one line. Only from what Azure
// DevOps reports (draft flag, merge status, votes, blocking policy evaluations, API-PR-3,
// API-PR-10): never from a process or a team's convention. Policies are told apart by their type
// id, never by their display text. Unknown evaluations, a ready PR and an auto-complete one: none.

const VOTE_APPROVED_WITH_SUGGESTIONS = 5;
const VOTE_WAITING_FOR_AUTHOR = -5;

const SATISFIED = new Set(["approved", "notApplicable"]);

type Reviewer = NonNullable<PullRequestAnswer["reviewers"]>[number];
type Source = Pick<PullRequestAnswer, "createdBy" | "reviewers">;

const isApprovedBy = (r: Reviewer) =>
  r.hasDeclined !== true && r.vote >= VOTE_APPROVED_WITH_SUGGESTIONS;

/** Approvals of people, groups vote through their members; the author's own only when asked. */
export function countApprovals(pr: Source, creatorVoteCounts: boolean): number {
  return (pr.reviewers ?? []).filter(
    (r) =>
      r.isContainer !== true && isApprovedBy(r) && (creatorVoteCounts || r.id !== pr.createdBy.id),
  ).length;
}

/**
 * The reviewers who sent the PR back (waiting for the author, rejected): policies do not count these
 * votes, so without them a PR could look ready. People are named; a group only when no member of it
 * has the same vote, since a group votes through its members. An answered -5 (answered.ts) is left
 * out, and a group's vote with it.
 */
export function feedbackReviewers(pr: Source, threads?: readonly PullRequestThread[]): string[] {
  const voters = (pr.reviewers ?? []).filter(
    (r) => r.id !== pr.createdBy.id && r.hasDeclined !== true && r.vote <= VOTE_WAITING_FOR_AUTHOR,
  );
  const people = voters.filter((r) => r.isContainer !== true);
  const answered = answeredWaits(pr, threads);
  const open = people.filter((r) => !answered.has(r.id));
  if (people.length) return open.map((r) => r.displayName);
  return voters.map((r) => r.displayName);
}

const typeOf = (e: PolicyEvaluation) => e.configuration.type.id.toLowerCase();

/** Nothing but the author approved and no policy asks for reviewers: nothing else would ask. */
export function lacksFirstApproval(
  pr: Source,
  evaluations: readonly PolicyEvaluation[] | undefined,
): boolean {
  return (
    evaluations !== undefined &&
    !evaluations.some(
      (e) =>
        e.configuration.isEnabled &&
        e.configuration.isBlocking &&
        typeOf(e) === MIN_REVIEWERS_POLICY,
    ) &&
    countApprovals(pr, false) === 0
  );
}

function policyStep(e: PolicyEvaluation, pr: Source): string | undefined {
  switch (typeOf(e)) {
    case BUILD_POLICY:
      return e.status === "running" || e.status === "queued"
        ? "Wait for the build"
        : "Fix the build";
    case MIN_REVIEWERS_POLICY: {
      const { minimumApproverCount = 1, creatorVoteCounts = false } =
        e.configuration.settings ?? {};
      const missing = Math.max(1, minimumApproverCount - countApprovals(pr, creatorVoteCounts));
      return `Get ${missing} more approval${missing === 1 ? "" : "s"}`;
    }
    default: {
      const name = e.configuration.type.displayName;
      return name ? `${name} not satisfied` : "A policy is not satisfied";
    }
  }
}

// Failed first, then the rest, as the API lists evaluations in no meaningful order (status.ts).
const rank = (e: PolicyEvaluation) => (e.status === "rejected" || e.status === "broken" ? 0 : 1);

/**
 * Next for a PR of mine; undefined when the evaluations are unknown, nothing is missing or
 * auto-complete is set. Steps are joined with " · ".
 */
export function nextStep(
  pr: PullRequestAnswer,
  evaluations: readonly PolicyEvaluation[] | undefined,
  /** The PR's threads, when read: an answered -5 asks for nothing (answered.ts). */
  threads?: readonly PullRequestThread[],
): string | undefined {
  if (!evaluations || pr.status !== "active" || pr.autoCompleteSetBy) return undefined;
  const steps: string[] = [];
  if (pr.isDraft === true) steps.push("Publish the draft");
  if (pr.mergeStatus === "conflicts") steps.push("Resolve the conflicts");
  const feedback = feedbackReviewers(pr, threads);
  steps.push(...feedback.map((name) => `Answer ${name}'s feedback`));
  const blocking = evaluations
    .filter(
      (e) =>
        e.configuration.isEnabled &&
        e.configuration.isBlocking &&
        !SATISFIED.has(e.status) &&
        // Chosen when completing, never a step of Next (021 FR-012).
        typeOf(e) !== MERGE_STRATEGY_POLICY,
    )
    .sort((a, b) => rank(a) - rank(b));
  for (const e of blocking) {
    // The votes asking for feedback come first: a reviewer policy waits on them.
    if (feedback.length && typeOf(e) === MIN_REVIEWERS_POLICY) continue;
    const step = policyStep(e, pr);
    if (step) steps.push(step);
  }
  if (!steps.length && !pr.isDraft && lacksFirstApproval(pr, evaluations))
    steps.push("No approvals yet");
  return steps.length ? [...new Set(steps)].join(" · ") : undefined;
}
