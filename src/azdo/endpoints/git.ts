import type { GitRef, GitRepository, ListAnswer, PolicyConfiguration } from "../../core/answers";
import type { Gateway } from "../gateway";

// Git and policy endpoints (007), no logic.

const enc = encodeURIComponent;

/** The repositories of a project, with their default branch (API-GIT-1). */
export async function repositories(
  gateway: Gateway,
  org: string,
  project: string,
): Promise<GitRepository[]> {
  const a = await gateway.json<ListAnswer<GitRepository>>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/git/repositories`,
    apiVersion: "7.1",
  });
  return a.value;
}

/** At most this many branches per repository: one page. */
export const REFS_PAGE = 1000;

/**
 * The branches of a repository (API-GIT-2), by repository id (no project needed). The gateway
 * gives no headers, so the continuation token (API-ORG-7) is not followed: a full page is
 * `complete: false`, and a branch missing from it is unknown.
 */
export async function refs(
  gateway: Gateway,
  org: string,
  repoId: string,
): Promise<{ refs: GitRef[]; complete: boolean }> {
  const a = await gateway.json<ListAnswer<GitRef>>({
    org,
    method: "GET",
    path: `/_apis/git/repositories/${enc(repoId)}/refs`,
    query: { filter: "heads/", $top: REFS_PAGE },
    apiVersion: "7.1",
  });
  return { refs: a.value, complete: a.value.length < REFS_PAGE };
}

/** The branch policies of a project (API-PR-8). */
export async function policyConfigurations(
  gateway: Gateway,
  org: string,
  project: string,
): Promise<PolicyConfiguration[]> {
  const a = await gateway.json<ListAnswer<PolicyConfiguration>>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/policy/configurations`,
    apiVersion: "7.1",
  });
  return a.value;
}
