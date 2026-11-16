import type { PullRequestAnswer } from "../answers";
import { prKey } from "../pullRequests/facts";
import type { Known, PullRequestFact, ReviewedFact } from "../sidebar/inputs";
import { voteLabel } from "./vote";

// The PRs I voted on in the last 14 days (009 story 3), from the lists 008's store already reads:
// the project's active list each cycle, and (API-PR-15) the PRs I reviewed that closed, every
// 10 minutes. Azure DevOps does not say when I voted without reading every thread (constitution
// IV), so "recent" is the PR's closing date, or its creation date while it is still open.

export const HISTORY_DAYS = 14;
const DAY_MS = 86_400_000;

export interface HistoryInput {
  active: Known<{ prs: readonly PullRequestAnswer[] }>;
  /** The reviewed PRs closed in the window; unknown or failed: the active ones only. */
  closed: Known<readonly PullRequestAnswer[]>;
  meId: string;
  now: number;
  /** Already listed as waiting (including "updated since your vote"): not listed twice. */
  waitingKeys: ReadonlySet<string>;
  factOf: (pr: PullRequestAnswer) => PullRequestFact;
}

export function reviewedRecently(i: HistoryInput): Known<ReviewedFact[]> {
  if (i.active.status !== "known") return i.active;
  const since = new Date(i.now - HISTORY_DAYS * DAY_MS).toISOString();
  const seen = new Set<string>();
  const closed = i.closed.status === "known" ? i.closed.value : [];
  const rows: ReviewedFact[] = [];
  for (const pr of [...i.active.value.prs, ...closed]) {
    const key = prKey(pr.repository.id, pr.pullRequestId);
    if (seen.has(key)) continue;
    seen.add(key);
    if (i.waitingKeys.has(key) || pr.isDraft || pr.createdBy.id === i.meId) continue;
    const vote = (pr.reviewers ?? []).find((r) => r.id === i.meId)?.vote;
    if (vote === undefined || vote === 0 || voteLabel(vote) === undefined) continue;
    const at = pr.status === "active" ? pr.creationDate : (pr.closedDate ?? pr.creationDate);
    if (at < since) continue;
    rows.push({ pr: i.factOf(pr), vote, at });
  }
  rows.sort((a, b) => b.at.localeCompare(a.at) || b.pr.id - a.pr.id);
  return { status: "known", value: rows, asOf: i.active.asOf };
}
