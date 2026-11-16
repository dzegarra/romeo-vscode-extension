import type { PullRequestAnswer, PullRequestIteration, PullRequestThread } from "../answers";
import { prKey } from "../pullRequests/facts";
import type { Known, PullRequestFact, ReviewFact, ReviewFacts } from "../sidebar/inputs";

// The pull requests waiting for my review (009 story 1, research R1–R4), picked from the
// project's active list that 008 reads each cycle: no request of its own.

const mineAsReviewer = (pr: PullRequestAnswer, meId: string) =>
  (pr.reviewers ?? []).find((r) => r.id === meId);

/** What scenario 4 reads for a PR: its threads (API-PR-4) and its iterations (API-PR-5). */
export interface ReviewInputs {
  threads: readonly PullRequestThread[];
  iterations: readonly PullRequestIteration[];
}

const WAITING_FOR_AUTHOR = -5;

/**
 * Active, published, not mine, and my own reviewer entry has not voted and not declined. A -5 vote
 * is `updatedSinceMyVote`, and reviews through a group (R4) are not in this slice.
 */
export function isWaitingForMe(pr: PullRequestAnswer, meId: string): boolean {
  if (pr.status !== "active" || pr.isDraft || pr.createdBy.id === meId) return false;
  const me = mineAsReviewer(pr, meId);
  return me !== undefined && me.vote === 0 && me.hasDeclined !== true;
}

/** An active, published PR of someone else where my own vote is -5 (waiting for the author). */
export function votedWaitForAuthor(pr: PullRequestAnswer, meId: string): boolean {
  if (pr.status !== "active" || pr.isDraft || pr.createdBy.id === meId) return false;
  return mineAsReviewer(pr, meId)?.vote === WAITING_FOR_AUTHOR;
}

/**
 * Scenario 4 (API-PR-13): my vote is -5 and the author pushed after my latest `VoteUpdate` thread.
 * Without that thread, or with only other iteration reasons, it is false: unknown means silent.
 */
export function updatedSinceMyVote(
  pr: PullRequestAnswer,
  meId: string,
  inputs: ReviewInputs,
): boolean {
  if (!votedWaitForAuthor(pr, meId)) return false;
  const votedAt = inputs.threads
    .filter(
      (t) =>
        t.properties?.["CodeReviewThreadType"]?.$value === "VoteUpdate" &&
        t.comments?.[0]?.author?.id === meId &&
        t.publishedDate !== undefined,
    )
    .map((t) => t.publishedDate as string)
    .sort()
    .at(-1);
  if (votedAt === undefined) return false;
  return inputs.iterations.some((i) => i.reason === "push" && i.createdDate > votedAt);
}

export function reviewFacts(
  active: Known<{ prs: readonly PullRequestAnswer[] }>,
  meId: string,
  factOf: (key: string) => PullRequestFact | undefined,
  inputsOf: (key: string) => ReviewInputs | undefined = () => undefined,
): ReviewFacts["waiting"] {
  if (active.status !== "known") return active;
  const rows = active.value.prs.flatMap((pr) => {
    const key = prKey(pr.repository.id, pr.pullRequestId);
    const waiting = isWaitingForMe(pr, meId);
    const inputs = waiting ? undefined : inputsOf(key);
    const updated = inputs !== undefined && updatedSinceMyVote(pr, meId, inputs);
    if (!waiting && !updated) return [];
    const fact = factOf(key);
    if (!fact) return [];
    const required = mineAsReviewer(pr, meId)?.isRequired === true;
    return [
      {
        pr: fact,
        required,
        publishedAt: fact.publishedAt ?? pr.creationDate,
        ...(updated ? { updatedSinceVote: true as const } : {}),
      },
    ];
  });
  rows.sort(
    (a, b) =>
      Number(b.required) - Number(a.required) ||
      a.publishedAt.localeCompare(b.publishedAt) ||
      a.pr.id - b.pr.id,
  );
  const value: ReviewFact[] = rows.map((r, order) => ({ ...r, order }));
  return { status: "known", value, asOf: active.asOf };
}
