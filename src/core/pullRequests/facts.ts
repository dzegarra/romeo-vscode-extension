import type { PolicyEvaluation, PullRequestAnswer, PullRequestThread } from "../answers";
import { descriptorOf } from "../avatars/descriptor";
import type { WorkItemCard } from "../myWork/model";
import type { PullRequestFact, PullRequestReviewer } from "../sidebar/inputs";
import { prStatus } from "./status";

// A pull request as the sidebar reads it (008 data-model): the PR of the list, its evaluations
// and threads when read, and the listed items that link it.

export interface PrDetails {
  evaluations: readonly PolicyEvaluation[];
  threads: readonly PullRequestThread[];
}

export const prKey = (repoId: string, id: number): string => `${repoId.toLowerCase()}/${id}`;

const OPEN_THREAD = new Set(["active", "pending"]);

/** Text threads (not the system ones, not deleted) whose status is active or pending: a thread counts by its first comment. */
export function countUnresolvedThreads(threads: readonly PullRequestThread[]): number {
  return threads.filter((t) => {
    const first = (t.comments ?? []).at(0);
    return (
      first?.commentType === "text" && first.isDeleted !== true && OPEN_THREAD.has(t.status ?? "")
    );
  }).length;
}

const threadType = (t: PullRequestThread) => t.properties?.["CodeReviewThreadType"]?.$value;

/** The last time the PR was published: its last `IsDraftUpdate` thread, else its creation. */
function publishedAt(pr: PullRequestAnswer, threads: readonly PullRequestThread[] | undefined) {
  if (pr.isDraft) return undefined;
  const updates = (threads ?? [])
    .filter((t) => threadType(t) === "IsDraftUpdate")
    .map((t) => t.publishedDate ?? t.lastUpdatedDate)
    .filter((d): d is string => d !== undefined)
    .sort((a, b) => a.localeCompare(b));
  return updates.at(-1) ?? pr.creationDate;
}

export function toFact(
  pr: PullRequestAnswer,
  details: PrDetails | undefined,
  meId: string,
  workItemIds: readonly number[],
): PullRequestFact {
  const authorKey = descriptorOf(pr.createdBy);
  const reviewers: PullRequestReviewer[] = (pr.reviewers ?? [])
    .filter((r) => r.isContainer !== true)
    .map((r) => {
      const personKey = descriptorOf(r);
      return {
        id: r.id,
        displayName: r.displayName,
        ...(r.uniqueName ? { uniqueName: r.uniqueName } : {}),
        ...(personKey ? { personKey } : {}),
        vote: r.vote,
        isRequired: r.isRequired === true,
      };
    });
  const s = prStatus(pr, details?.evaluations);
  const published = publishedAt(pr, details?.threads);
  const unresolved = countUnresolvedThreads(details?.threads ?? []);
  return {
    key: prKey(pr.repository.id, pr.pullRequestId),
    repoId: pr.repository.id,
    repoName: pr.repository.name,
    id: pr.pullRequestId,
    title: pr.title,
    sourceBranch: pr.sourceRefName.replace(/^refs\/heads\//, ""),
    mine: pr.createdBy.id === meId,
    author: pr.createdBy.displayName,
    ...(authorKey ? { personKey: authorKey } : {}),
    ...(pr.createdBy.uniqueName ? { authorUniqueName: pr.createdBy.uniqueName } : {}),
    ...(reviewers.length ? { reviewers } : {}),
    isDraft: pr.isDraft === true,
    status: pr.status,
    ...(published ? { publishedAt: published } : {}),
    ...(pr.status !== "active" && pr.closedDate ? { closedAt: pr.closedDate } : {}),
    statusId: s.statusId,
    statusLabel: s.label,
    ci: s.ci,
    changesRequested: s.changesRequested,
    conflicts: s.conflicts,
    unresolvedComments: unresolved,
    nothingBlocks: s.nothingBlocks,
    autoComplete: s.autoComplete,
    approvals: s.approvals,
    ...(pr.lastMergeSourceCommit ? { sourceCommit: pr.lastMergeSourceCommit.commitId } : {}),
    workItemIds: [...workItemIds],
  };
}

/** What can change a PR's status: its details are read again when this changes (research R6). */
export function fingerprint(pr: PullRequestAnswer): string {
  return JSON.stringify([
    pr.status,
    pr.isDraft === true,
    pr.mergeStatus ?? "",
    pr.lastMergeSourceCommit?.commitId ?? "",
    (pr.reviewers ?? []).map((r) => `${r.id}:${r.vote}`).sort((a, b) => a.localeCompare(b)),
    pr.autoCompleteSetBy?.id ?? "",
  ]);
}

/** The PRs the cards link (item or task rows), by key, with the cards that link them. */
export function linkedPullRequests(
  cards: readonly Pick<WorkItemCard, "id" | "pullRequestRefs">[],
): Map<string, { repoId: string; id: number; workItemIds: number[] }> {
  const out = new Map<string, { repoId: string; id: number; workItemIds: number[] }>();
  for (const c of cards)
    for (const r of c.pullRequestRefs) {
      const key = prKey(r.repoId, r.id).toLowerCase();
      const entry = out.get(key) ?? { repoId: r.repoId, id: r.id, workItemIds: [] };
      if (!entry.workItemIds.includes(c.id)) entry.workItemIds.push(c.id);
      out.set(key, entry);
    }
  return out;
}
