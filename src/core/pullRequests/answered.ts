import type { PullRequestAnswer, PullRequestIteration, PullRequestThread } from "../answers";

// An answered "waiting for author" vote (010 story 2, 052/FR-003, FR-006): Azure DevOps keeps a
// -5 until the reviewer changes it, so once the author pushed after it and resolved every thread
// that reviewer started, the PR waits on the reviewer, not on the author. Unknown threads answer
// nothing (constitution II). -10 (rejected) is never answered.

const WAITING_FOR_AUTHOR = -5;
const OPEN = new Set(["active", "pending"]);

const threadType = (t: PullRequestThread) => t.properties?.["CodeReviewThreadType"]?.$value;
const time = (d: string | undefined) => (d === undefined ? NaN : Date.parse(d));

const isTextThread = (t: PullRequestThread): boolean => {
  const first = (t.comments ?? []).at(0);
  return first?.commentType === "text" && first.isDeleted !== true;
};

/** The latest `VoteUpdate` thread (API-PR-12) by this voter, in ms; NaN when there is none. */
function latestVote(threads: readonly PullRequestThread[], voterId: string): number {
  const dates = threads
    .filter((t) => threadType(t) === "VoteUpdate" && t.comments?.[0]?.author?.id === voterId)
    .map((t) => time(t.publishedDate))
    .filter((n) => !Number.isNaN(n));
  return dates.length ? Math.max(...dates) : NaN;
}

/** The latest push by date (API-PR-13), in ms; -Infinity when there is none. */
export function latestPush(
  threads: readonly PullRequestThread[],
  iterations?: readonly PullRequestIteration[],
): number {
  const dates = [
    ...threads.filter((t) => threadType(t) === "RefUpdate").map((t) => time(t.publishedDate)),
    ...(iterations ?? []).filter((i) => i.reason === "push").map((i) => time(i.createdDate)),
  ].filter((n) => !Number.isNaN(n));
  return dates.length ? Math.max(...dates) : -Infinity;
}

/**
 * The ids of the person reviewers whose -5 is answered: a push came after their latest vote and no
 * text thread they started is active or pending. Empty when the threads are unknown, or when a
 * vote has no `VoteUpdate` thread to date it.
 */
export function answeredWaits(
  pr: Pick<PullRequestAnswer, "reviewers">,
  threads: readonly PullRequestThread[] | undefined,
  iterations?: readonly PullRequestIteration[],
): Set<string> {
  const out = new Set<string>();
  if (!threads) return out;
  const pushed = latestPush(threads, iterations);
  for (const r of pr.reviewers ?? []) {
    if (r.isContainer === true || r.vote !== WAITING_FOR_AUTHOR) continue;
    const voted = latestVote(threads, r.id);
    if (Number.isNaN(voted) || pushed <= voted) continue;
    const open = threads.some(
      (t) => isTextThread(t) && t.comments?.[0]?.author?.id === r.id && OPEN.has(t.status ?? ""),
    );
    if (!open) out.add(r.id);
  }
  return out;
}

/**
 * Whether a reviewer sent the PR back and it is still the author's move: a -10, or a -5 not
 * answered. A group votes through its members, so a group's -5 counts only when no person has -5.
 */
export function changesRequestedBy(
  pr: Pick<PullRequestAnswer, "reviewers">,
  threads: readonly PullRequestThread[] | undefined,
  iterations?: readonly PullRequestIteration[],
): boolean {
  const reviewers = pr.reviewers ?? [];
  const answered = answeredWaits(pr, threads, iterations);
  const personWaits = reviewers.some(
    (r) => r.isContainer !== true && r.vote === WAITING_FOR_AUTHOR,
  );
  return reviewers.some(
    (r) =>
      r.vote < WAITING_FOR_AUTHOR ||
      (r.vote === WAITING_FOR_AUTHOR &&
        (r.isContainer === true ? !personWaits : !answered.has(r.id))),
  );
}
