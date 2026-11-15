import type { PullRequestAnswer } from "../answers";
import { prKey } from "../pullRequests/facts";
import type { Known, PullRequestFact, ReviewFact, ReviewFacts } from "../sidebar/inputs";

// The pull requests waiting for my review (009 story 1, research R1–R4), picked from the
// project's active list that 008 reads each cycle: no request of its own.

const mineAsReviewer = (pr: PullRequestAnswer, meId: string) =>
  (pr.reviewers ?? []).find((r) => r.id === meId);

/**
 * Active, published, not mine, and my own reviewer entry has not voted and not declined. A -5 vote
 * ("updated since your vote", R3) and reviews through a group (R4) are not in this slice.
 */
export function isWaitingForMe(pr: PullRequestAnswer, meId: string): boolean {
  if (pr.status !== "active" || pr.isDraft || pr.createdBy.id === meId) return false;
  const me = mineAsReviewer(pr, meId);
  return me !== undefined && me.vote === 0 && me.hasDeclined !== true;
}

export function reviewFacts(
  active: Known<{ prs: readonly PullRequestAnswer[] }>,
  meId: string,
  factOf: (key: string) => PullRequestFact | undefined,
): ReviewFacts["waiting"] {
  if (active.status !== "known") return active;
  const rows = active.value.prs.flatMap((pr) => {
    if (!isWaitingForMe(pr, meId)) return [];
    const fact = factOf(prKey(pr.repository.id, pr.pullRequestId));
    if (!fact) return [];
    const required = mineAsReviewer(pr, meId)?.isRequired === true;
    return [{ pr: fact, required, publishedAt: fact.publishedAt ?? pr.creationDate }];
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
