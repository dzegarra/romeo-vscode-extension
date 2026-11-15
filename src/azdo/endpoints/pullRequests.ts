import type {
  ListAnswer,
  PolicyEvaluation,
  PullRequestAnswer,
  PullRequestThread,
} from "../../core/answers";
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
