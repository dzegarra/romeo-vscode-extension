import type { DetailsInputs } from "./inputs";
import { branchKey } from "../branches/key";
import { prKey } from "../pullRequests/facts";
import type { BranchRef, PullRequestFact } from "../sidebar/inputs";
import { followedPullRequest } from "../sidebar/track";

// What the details panel's actions act on (012, research R7): the item's branch and its followed
// pull request, by the same rules as the sidebar's track (010). The buttons (actions.ts) and the
// flows (views/detailsTargets.ts) both read them, so a button never names one branch and runs
// another. Pure.

/** The branch the item's Checkout and delete act on: a linked branch that exists and is not checked out, else the first. */
export function itemBranch(inputs: DetailsInputs): BranchRef | undefined {
  const refs = inputs.card?.branchRefs ?? [];
  if (refs.length === 0) return undefined;
  const facts = inputs.branchFacts;
  const exists = facts?.exists.status === "known" ? facts.exists.value : {};
  const current = facts?.current.status === "known" ? facts.current.value : null;
  const here = (r: BranchRef) =>
    current !== null && branchKey(current.repoId, current.branch) === branchKey(r.repoId, r.branch);
  return (
    refs.find((r) => exists[branchKey(r.repoId, r.branch)] === true && !here(r)) ??
    refs.find((r) => !here(r)) ??
    refs[0]
  );
}

/** The pull request the item's actions follow (010's `followedPullRequest`), when it is known. */
export function itemPullRequest(inputs: DetailsInputs): PullRequestFact | undefined {
  const refs = inputs.card?.pullRequestRefs ?? [];
  const facts = inputs.prFacts;
  if (refs.length === 0 || !facts) return undefined;
  const all = new Map<string, PullRequestFact>();
  for (const k of [facts.linked, facts.mine]) {
    if (k.status !== "known") continue;
    const list = Array.isArray(k.value) ? k.value : Object.values(k.value);
    for (const p of list) all.set(p.key, p);
  }
  const found = refs.flatMap((r) => all.get(prKey(r.repoId, r.id)) ?? []);
  const current = inputs.branchFacts?.current;
  const openRepoId = current?.status === "known" ? current.value?.repoId : undefined;
  return followedPullRequest(found, openRepoId).followed;
}

/** The linked branch of the item that a branch row names (repository case-insensitive), as the item holds it. */
export function linkedBranchRow(
  inputs: DetailsInputs,
  repoId: string,
  branch: string,
): BranchRef | undefined {
  const key = branchKey(repoId, branch);
  return (inputs.card?.branchRefs ?? []).find((r) => branchKey(r.repoId, r.branch) === key);
}

/**
 * The active pull request `prId` of a branch row (013 FR-008): from the facts of the user's pull
 * requests and the linked ones, in the row's repository with the row's branch as source (the rule
 * `buildBranches` shows its badges by). Undefined when the row has no such pull request.
 */
export function branchRowPullRequest(
  inputs: DetailsInputs,
  row: BranchRef,
  prId: number,
): PullRequestFact | undefined {
  const facts = inputs.prFacts;
  if (!facts) return undefined;
  for (const k of [facts.mine, facts.linked]) {
    if (k.status !== "known") continue;
    const list = Array.isArray(k.value) ? k.value : Object.values(k.value);
    const found = list.find(
      (p) =>
        p.id === prId &&
        p.status === "active" &&
        p.repoId.toLowerCase() === row.repoId.toLowerCase() &&
        p.sourceBranch === row.branch,
    );
    if (found) return found;
  }
  return undefined;
}
