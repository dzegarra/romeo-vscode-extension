// What the worktree classifier reads from the stores the extension already holds (026 US3): the PRs, the
// reviews and the work items of the open repository, as `hygiene.ts` wants them. Pure: no "vscode" import and no
// request. A source that is not loaded gives `undefined`, which the classifier reads as "in use" (constitution II).

import type { PullRequestAnswer } from "../answers";
import type { WorkItemCard } from "../myWork/model";
import { isClosed } from "../process/stateCategory";
import type { Known, PullRequestFact } from "../sidebar/inputs";
import type { ActiveReview, KnownPullRequest, KnownWorkItem } from "./hygiene";

const HEADS = "refs/heads/";
const shortName = (ref: string): string => (ref.startsWith(HEADS) ? ref.slice(HEADS.length) : ref);
const sameId = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** The PRs of the open repository known from the user's PRs and the PRs linked to the listed work items. */
export function knownPullRequests(
  mine: Known<PullRequestFact[]>,
  linked: Known<Record<string, PullRequestFact>>,
  repoId: string,
): KnownPullRequest[] {
  const facts = [
    ...(mine.status === "known" ? mine.value : []),
    ...(linked.status === "known" ? Object.values(linked.value) : []),
  ];
  const seen = new Set<string>();
  const result: KnownPullRequest[] = [];
  for (const pr of facts) {
    if (!sameId(pr.repoId, repoId) || seen.has(pr.key)) continue;
    seen.add(pr.key);
    result.push({
      id: pr.id,
      title: pr.title,
      sourceBranch: pr.sourceBranch,
      ...(pr.targetBranch ? { targetBranch: pr.targetBranch } : {}),
      status: pr.status,
      mine: pr.mine,
    });
  }
  return result;
}

/** The PRs of the open repository the user reviewed that are closed (009's closed list): never `mine`. */
export function closedReviewedPullRequests(
  closed: Known<readonly PullRequestAnswer[]>,
  repoId: string,
): KnownPullRequest[] {
  if (closed.status !== "known") return [];
  return closed.value
    .filter((pr) => pr.status !== "active" && sameId(pr.repository.id, repoId))
    .map((pr) => ({
      id: pr.pullRequestId,
      title: pr.title,
      sourceBranch: shortName(pr.sourceRefName),
      targetBranch: shortName(pr.targetRefName),
      status: pr.status,
      mine: false,
    }));
}

/**
 * The active PRs of the open repository where the user is a reviewer (not the author), with their vote.
 * Undefined unless the project's active list is known and complete: a review missing from a partial list
 * must not read as "over".
 */
export function activeReviewsOf(
  active: Known<{ prs: readonly PullRequestAnswer[]; complete: boolean }>,
  meId: string,
  repoId: string,
): ActiveReview[] | undefined {
  if (active.status !== "known" || !active.value.complete) return undefined;
  return active.value.prs.flatMap((pr) => {
    if (pr.status !== "active" || pr.createdBy.id === meId || !sameId(pr.repository.id, repoId)) {
      return [];
    }
    const me = (pr.reviewers ?? []).find((r) => r.id === meId && r.isContainer !== true);
    return me
      ? [
          {
            id: pr.pullRequestId,
            title: pr.title,
            sourceBranch: shortName(pr.sourceRefName),
            myVote: me.vote,
          },
        ]
      : [];
  });
}

/** The ids of the user's active PRs of the open repository; undefined unless the user's PRs are known. */
export function activeOwnPullRequestIds(
  mine: Known<PullRequestFact[]>,
  repoId: string,
): number[] | undefined {
  return mine.status === "known"
    ? mine.value
        .filter((pr) => pr.mine && pr.status === "active" && sameId(pr.repoId, repoId))
        .map((pr) => pr.id)
    : undefined;
}

/**
 * The listed work items and their tasks with the branches of the open repository they link to. `closed` is the
 * state category (Completed or Removed, from the process metadata of 002): a state name is never read here.
 */
export function knownWorkItems(cards: readonly WorkItemCard[], repoId: string): KnownWorkItem[] {
  const branches = (refs: readonly { repoId: string; branch: string }[] | undefined): string[] => [
    ...new Set((refs ?? []).filter((b) => sameId(b.repoId, repoId)).map((b) => b.branch)),
  ];
  return cards.flatMap((card) => [
    {
      id: card.id,
      title: card.title,
      state: card.state,
      branchNames: branches(card.branchRefs),
      closed: isClosed(card.category),
    },
    ...card.rows.map((row) => ({
      id: row.id,
      title: row.title,
      state: row.state,
      branchNames: branches(row.branchRefs),
      closed: isClosed(row.category),
    })),
  ]);
}
