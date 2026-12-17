import type { PolicyEvaluation, PullRequestAnswer, PullRequestThread } from "../answers";
import { descriptorOf } from "../avatars/descriptor";
import type { WorkItemCard } from "../myWork/model";
import type { PullRequestFact, PullRequestReviewer } from "../sidebar/inputs";
import { approvalCompletes } from "../reviews/reviewNotes";
import { myComments } from "./events";
import { nextStep } from "./next";
import { policyKey, type PolicyInputs } from "./refresh";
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
  const s = prStatus(pr, details?.evaluations, details?.threads);
  const published = publishedAt(pr, details?.threads);
  const unresolved = countUnresolvedThreads(details?.threads ?? []);
  const next =
    pr.createdBy.id === meId ? nextStep(pr, details?.evaluations, details?.threads) : undefined;
  const mine = pr.createdBy.id === meId;
  const comments = mine ? undefined : myComments(details?.threads, meId);
  const completes = !mine && approvalCompletes(pr, details?.evaluations, meId);
  const review =
    completes || comments
      ? {
          ...(completes ? { approvalCompletes: true as const } : {}),
          ...(comments ? { myComments: comments } : {}),
        }
      : undefined;
  return {
    key: prKey(pr.repository.id, pr.pullRequestId),
    repoId: pr.repository.id,
    repoName: pr.repository.name,
    id: pr.pullRequestId,
    title: pr.title,
    sourceBranch: pr.sourceRefName.replace(/^refs\/heads\//, ""),
    ...(pr.targetRefName ? { targetBranch: pr.targetRefName.replace(/^refs\/heads\//, "") } : {}),
    mine: pr.createdBy.id === meId,
    author: pr.createdBy.displayName,
    ...(authorKey ? { personKey: authorKey } : {}),
    ...(pr.createdBy.uniqueName ? { authorUniqueName: pr.createdBy.uniqueName } : {}),
    ...(reviewers.length ? { reviewers } : {}),
    isDraft: pr.isDraft === true,
    status: pr.status,
    ...(pr.creationDate ? { createdAt: pr.creationDate } : {}),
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
    ...(next ? { next } : {}),
    ...(review ? { review } : {}),
  };
}

/** The inputs of a PR's policy key: what the PR itself carries, plus what the caller has read. */
export function policyInputsOf(
  pr: PullRequestAnswer,
  extra: { unresolvedThreads?: number; workItemIds?: readonly number[] } = {},
): PolicyInputs {
  return {
    ...(pr.lastMergeSourceCommit ? { sourceCommit: pr.lastMergeSourceCommit.commitId } : {}),
    ...(pr.lastMergeTargetCommit ? { targetCommit: pr.lastMergeTargetCommit.commitId } : {}),
    isDraft: pr.isDraft === true,
    ...(pr.mergeStatus ? { mergeStatus: pr.mergeStatus } : {}),
    ...(pr.autoCompleteSetBy ? { autoCompleteBy: pr.autoCompleteSetBy.id } : {}),
    reviewers: (pr.reviewers ?? []).map((r) => ({
      id: r.id,
      vote: r.vote,
      isRequired: r.isRequired === true,
    })),
    ...(extra.unresolvedThreads !== undefined
      ? { unresolvedThreads: extra.unresolvedThreads }
      : {}),
    ...(extra.workItemIds ? { workItemIds: extra.workItemIds } : {}),
  };
}

/**
 * What can change a PR's status: its details are read again when this changes (research R6). The
 * policy key without the target commit, unresolved count and links, so 009's iterations keep
 * their behaviour.
 */
export function fingerprint(pr: PullRequestAnswer): string {
  const { targetCommit: _t, ...inputs } = policyInputsOf(pr);
  return JSON.stringify([pr.status, policyKey(inputs)]);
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
