import type {
  ListAnswer,
  PolicyEvaluation,
  PullRequestAnswer,
  PullRequestCommit,
  PullRequestIteration,
  PullRequestThread,
} from "../../core/answers";
import { isAzdoError } from "../errors";
import type { Gateway } from "../gateway";

// Pull request endpoints (008), no logic.

const enc = encodeURIComponent;

export interface PullRequestCriteria {
  status: "active" | "completed" | "abandoned" | "all";
  creatorId?: string;
  reviewerId?: string;
  /** With `queryTimeRangeType`: only PRs created or closed since then (API-PR-9). */
  minTime?: string;
  queryTimeRangeType?: "created" | "closed";
  top?: number;
  /** Skips this many PRs: the next page of a full `top` (API-PR-17). */
  skip?: number;
}

/** The PRs of every repository of a project, by criteria (API-PR-9). */
export async function projectPullRequests(
  gateway: Gateway,
  org: string,
  project: string,
  c: PullRequestCriteria,
): Promise<PullRequestAnswer[]> {
  const a = await gateway.json<ListAnswer<PullRequestAnswer>>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/git/pullrequests`,
    query: {
      "searchCriteria.status": c.status,
      "searchCriteria.creatorId": c.creatorId,
      "searchCriteria.reviewerId": c.reviewerId,
      "searchCriteria.minTime": c.minTime,
      "searchCriteria.queryTimeRangeType": c.queryTimeRangeType,
      $top: c.top ?? 200,
      $skip: c.skip,
    },
    apiVersion: "7.1",
  });
  return a.value;
}

/** One PR by id, at organization level (API-PR-9). */
export function pullRequestById(
  gateway: Gateway,
  org: string,
  id: number,
): Promise<PullRequestAnswer> {
  return gateway.json<PullRequestAnswer>({
    org,
    method: "GET",
    path: `/_apis/git/pullrequests/${id}`,
    apiVersion: "7.1",
  });
}

/** The ids of the work items linked to a PR (API-DEV-2, API-PR-10: the ids are strings). */
export async function pullRequestWorkItemIds(
  gateway: Gateway,
  org: string,
  repoId: string,
  prId: number,
): Promise<number[]> {
  const a = await gateway.json<ListAnswer<{ id: string }>>({
    org,
    method: "GET",
    path: `/_apis/git/repositories/${enc(repoId)}/pullrequests/${prId}/workitems`,
    apiVersion: "7.1",
  });
  return a.value.map((w) => Number(w.id)).filter((n) => Number.isInteger(n) && n > 0);
}

/** The policy evaluations of a PR (API-PR-3: preview version only). */
export async function policyEvaluations(
  gateway: Gateway,
  org: string,
  project: string,
  projectId: string,
  prId: number,
): Promise<PolicyEvaluation[]> {
  const a = await gateway.json<ListAnswer<PolicyEvaluation>>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/policy/evaluations`,
    query: { artifactId: `vstfs:///CodeReview/CodeReviewId/${projectId}/${prId}` },
    apiVersion: "7.1-preview.1",
  });
  return a.value;
}

/** The threads of a PR (API-PR-4). */
export async function pullRequestThreads(
  gateway: Gateway,
  org: string,
  repoId: string,
  prId: number,
): Promise<PullRequestThread[]> {
  const a = await gateway.json<ListAnswer<PullRequestThread>>({
    org,
    method: "GET",
    path: `/_apis/git/repositories/${enc(repoId)}/pullrequests/${prId}/threads`,
    apiVersion: "7.1",
  });
  return a.value;
}

/** The pushes of a PR (API-PR-5, API-PR-13). */
export async function pullRequestIterations(
  gateway: Gateway,
  org: string,
  repoId: string,
  prId: number,
): Promise<PullRequestIteration[]> {
  const a = await gateway.json<ListAnswer<PullRequestIteration>>({
    org,
    method: "GET",
    path: `/_apis/git/repositories/${enc(repoId)}/pullrequests/${prId}/iterations`,
    apiVersion: "7.1",
  });
  return a.value;
}

/**
 * The files changed by one push (API-PR-5): `$top=limit+1`, so one more entry than `limit` says the
 * answer was cut ("N+ files") without reading the rest.
 */
export async function iterationChanges(
  gateway: Gateway,
  org: string,
  repoId: string,
  prId: number,
  iterationId: number,
  limit: number,
): Promise<{ files: number; capped: boolean }> {
  const a = await gateway.json<{ changeEntries?: unknown[] }>({
    org,
    method: "GET",
    path: `/_apis/git/repositories/${enc(repoId)}/pullrequests/${prId}/iterations/${iterationId}/changes`,
    query: { $top: limit + 1 },
    apiVersion: "7.1",
  });
  const n = a.changeEntries?.length ?? 0;
  return n > limit ? { files: limit, capped: true } : { files: n, capped: false };
}

/** Entries asked per page of changes, and the pages followed before the answer is called too big. */
const CHANGES_PAGE = 1000;
const CHANGES_PAGES = 5;

/**
 * The paths changed by a PR, base to head: the last iteration with `$compareTo=0` (API-PR-20). A
 * deleted file has its path in `originalPath`. The answer pages (`nextSkip`/`nextTop`); more than
 * CHANGES_PAGES pages throws, so the caller stays silent rather than judge a cut list (II).
 */
export async function changedPaths(
  gateway: Gateway,
  org: string,
  repoId: string,
  prId: number,
  iterationId: number,
): Promise<string[]> {
  const paths: string[] = [];
  let skip = 0;
  for (let page = 0; page < CHANGES_PAGES; page++) {
    const a = await gateway.json<{
      changeEntries?: { item?: { path?: string | null }; originalPath?: string | null }[];
      nextSkip?: number;
      nextTop?: number;
    }>({
      org,
      method: "GET",
      path: `/_apis/git/repositories/${enc(repoId)}/pullrequests/${prId}/iterations/${iterationId}/changes`,
      query: { $compareTo: 0, $top: CHANGES_PAGE, $skip: skip },
      apiVersion: "7.1",
    });
    const entries = a.changeEntries ?? [];
    for (const e of entries) {
      const p = e.item?.path ?? e.originalPath;
      if (p) paths.push(p.replace(/^\/+/, ""));
    }
    // A full page may be cut even when the answer does not say so: ask the next one.
    const more = ((a.nextSkip ?? 0) > 0 && (a.nextTop ?? 0) > 0) || entries.length >= CHANGES_PAGE;
    if (!more) return paths;
    skip = a.nextSkip || skip + entries.length;
  }
  throw new Error(`The changes of pull request ${prId} are too many to read`);
}

/** The labels of a PR (API-PR-19). The PR list answer already carries them: this is for one PR. */
export async function prLabels(
  gateway: Gateway,
  org: string,
  repoId: string,
  prId: number,
): Promise<string[]> {
  const a = await gateway.json<{ value: { name: string; active?: boolean }[] }>({
    org,
    method: "GET",
    path: `/_apis/git/repositories/${enc(repoId)}/pullrequests/${prId}/labels`,
    apiVersion: "7.1",
  });
  return a.value.filter((l) => l.active !== false).map((l) => l.name);
}

/** Adds a label to a PR (API-PR-19); answers 200. Asked for by the user (constitution III). */
export function addPrLabel(
  gateway: Gateway,
  org: string,
  repoId: string,
  prId: number,
  name: string,
): Promise<{ id: string; name: string }> {
  return gateway.json<{ id: string; name: string }>({
    org,
    method: "POST",
    path: `/_apis/git/repositories/${enc(repoId)}/pullrequests/${prId}/labels`,
    body: { name },
    apiVersion: "7.1",
  });
}

/** The commits of a PR, newest first (API-PR-16). */
export async function pullRequestCommits(
  gateway: Gateway,
  org: string,
  repoId: string,
  prId: number,
): Promise<PullRequestCommit[]> {
  const a = await gateway.json<ListAnswer<PullRequestCommit>>({
    org,
    method: "GET",
    path: `/_apis/git/repositories/${enc(repoId)}/pullrequests/${prId}/commits`,
    apiVersion: "7.1",
  });
  return a.value;
}

// ---- Writes (008 write slice). Each one is asked for by the user (constitution III).

/** The body of `POST …/pullrequests` (API-PR-1). */
export interface CreatePullRequestBody {
  sourceRefName: string;
  targetRefName: string;
  title: string;
  isDraft: boolean;
  workItemRefs: { id: string }[];
}

/** Creates a PR (API-PR-1). `mergeStatus` starts `queued`. */
export function createPullRequest(
  gateway: Gateway,
  org: string,
  repoId: string,
  body: CreatePullRequestBody,
): Promise<PullRequestAnswer> {
  return gateway.json<PullRequestAnswer>({
    org,
    method: "POST",
    path: `/_apis/git/repositories/${enc(repoId)}/pullrequests`,
    body,
    apiVersion: "7.1",
  });
}

/** Publishes a draft (API-PR-3). */
export function publishPullRequest(
  gateway: Gateway,
  org: string,
  repoId: string,
  prId: number,
): Promise<PullRequestAnswer> {
  return patch(gateway, org, repoId, prId, { isDraft: false });
}

export interface CompletionOptionsBody {
  mergeStrategy: string;
  deleteSourceBranch: boolean;
  transitionWorkItems: boolean;
}

/**
 * Completes a PR with the commit the user saw (API-PR-10). The answer is 200 with the PR still
 * `active` and `mergeStatus: queued`: the merge happens a few seconds later, so the caller reads
 * the PR again. `stale: true` when the source branch moved (409, `GitPullRequestStaleException`);
 * any other refusal throws with the server's message.
 */
export async function completePullRequest(
  gateway: Gateway,
  org: string,
  repoId: string,
  prId: number,
  seenCommit: string,
  options: CompletionOptionsBody,
): Promise<{ stale: false; pr: PullRequestAnswer } | { stale: true }> {
  try {
    const pr = await patch(gateway, org, repoId, prId, {
      status: "completed",
      lastMergeSourceCommit: { commitId: seenCommit },
      completionOptions: options,
    });
    return { stale: false, pr };
  } catch (e) {
    if (isAzdoError(e) && e.typeKey === "GitPullRequestStaleException") return { stale: true };
    throw e;
  }
}

/** Sets auto-complete for the user with the same options (API-PR-6). */
export function setAutoComplete(
  gateway: Gateway,
  org: string,
  repoId: string,
  prId: number,
  meId: string,
  options: CompletionOptionsBody,
): Promise<PullRequestAnswer> {
  return patch(gateway, org, repoId, prId, {
    autoCompleteSetBy: { id: meId },
    completionOptions: options,
  });
}

/** The empty identity: `autoCompleteSetBy` with it cancels auto-complete (API-PR-10; `null` does nothing). */
export const NO_IDENTITY = "00000000-0000-0000-0000-000000000000";

export function cancelAutoComplete(
  gateway: Gateway,
  org: string,
  repoId: string,
  prId: number,
): Promise<PullRequestAnswer> {
  return patch(gateway, org, repoId, prId, { autoCompleteSetBy: { id: NO_IDENTITY } });
}

/** Restart merge (API-PR-18): `mergeStatus: queued` makes Azure DevOps merge again; the source is not touched. */
export function restartMerge(
  gateway: Gateway,
  org: string,
  repoId: string,
  prId: number,
): Promise<PullRequestAnswer> {
  return patch(gateway, org, repoId, prId, { mergeStatus: "queued" });
}

/** Moves an active PR to another target branch (API-PR-11); `targetBranch` is a short name. */
export function retarget(
  gateway: Gateway,
  org: string,
  repoId: string,
  prId: number,
  targetBranch: string,
): Promise<PullRequestAnswer> {
  return patch(gateway, org, repoId, prId, { targetRefName: `refs/heads/${targetBranch}` });
}

function patch(
  gateway: Gateway,
  org: string,
  repoId: string,
  prId: number,
  body: unknown,
): Promise<PullRequestAnswer> {
  return gateway.json<PullRequestAnswer>({
    org,
    method: "PATCH",
    path: `/_apis/git/repositories/${enc(repoId)}/pullrequests/${prId}`,
    body,
    apiVersion: "7.1",
  });
}

// ---- Writes (009 write slice). Each one is asked for by the user (constitution III).

/**
 * My vote (API-PR-12): 10, 5, -5, -10, or 0 to reset. `isRequired` is sent as read: without it
 * the server makes a required reviewer optional. A user who is not a reviewer yet becomes one.
 */
export function setVote(
  gateway: Gateway,
  org: string,
  repoId: string,
  prId: number,
  meId: string,
  vote: number,
  isRequired?: boolean,
): Promise<{ vote: number; isRequired?: boolean }> {
  return gateway.json({
    org,
    method: "PUT",
    path: `/_apis/git/repositories/${enc(repoId)}/pullrequests/${prId}/reviewers/${enc(meId)}`,
    body: { vote, ...(isRequired === undefined ? {} : { isRequired }) },
    apiVersion: "7.1",
  });
}

/** A comment on the PR as a new active thread, with no file or line (API-PR-14). */
export function addComment(
  gateway: Gateway,
  org: string,
  repoId: string,
  prId: number,
  content: string,
): Promise<PullRequestThread> {
  return gateway.json<PullRequestThread>({
    org,
    method: "POST",
    path: `/_apis/git/repositories/${enc(repoId)}/pullrequests/${prId}/threads`,
    body: { comments: [{ parentCommentId: 0, content, commentType: 1 }], status: 1 },
    apiVersion: "7.1",
  });
}
