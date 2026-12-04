import type { GitRef, GitRepository, ListAnswer, PolicyConfiguration } from "../../core/answers";
import { AzdoError } from "../errors";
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

const NO_OBJECT = "0".repeat(40);

/**
 * The head of one branch, compared exactly (the `filter` of API-GIT-2 matches by prefix);
 * undefined when the branch does not exist.
 */
export async function refHead(
  gateway: Gateway,
  org: string,
  repoId: string,
  branch: string,
): Promise<string | undefined> {
  const a = await gateway.json<ListAnswer<GitRef>>({
    org,
    method: "GET",
    path: `/_apis/git/repositories/${enc(repoId)}/refs`,
    query: { filter: `heads/${branch}` },
    apiVersion: "7.1",
  });
  return a.value.find((r) => r.name === `refs/heads/${branch}`)?.objectId;
}

/**
 * The display name of the creator of one branch (API-GIT-2), compared exactly like `refHead`;
 * undefined when the branch is not on the server or the answer has no creator.
 */
export async function refCreator(
  gateway: Gateway,
  org: string,
  repoId: string,
  branch: string,
): Promise<string | undefined> {
  const a = await gateway.json<ListAnswer<GitRef & { creator?: { displayName?: string } }>>({
    org,
    method: "GET",
    path: `/_apis/git/repositories/${enc(repoId)}/refs`,
    query: { filter: `heads/${branch}` },
    apiVersion: "7.1",
  });
  return a.value.find((r) => r.name === `refs/heads/${branch}`)?.creator?.displayName;
}

interface RefUpdateAnswer {
  value: { success?: boolean; updateStatus?: string }[];
}

/**
 * Creates a branch at a commit (API-GIT-3, API-GIT-7). A name that already exists answers 200
 * with `success: false`, `staleOldObjectId`: `created: false`, nothing changed.
 */
export async function createRef(
  gateway: Gateway,
  org: string,
  repoId: string,
  branch: string,
  commitId: string,
): Promise<{ created: boolean; status: string }> {
  const a = await gateway.json<RefUpdateAnswer>({
    org,
    method: "POST",
    path: `/_apis/git/repositories/${enc(repoId)}/refs`,
    body: [{ name: `refs/heads/${branch}`, oldObjectId: NO_OBJECT, newObjectId: commitId }],
    apiVersion: "7.1",
  });
  const r = a.value[0];
  return { created: r?.success === true, status: r?.updateStatus ?? "unknown" };
}

/**
 * Deletes a branch (API-GIT-4: the server ignores `oldObjectId`, so the caller reads the head
 * itself right before). `deleted: false` when the answer is not a success.
 */
export async function deleteRef(
  gateway: Gateway,
  org: string,
  repoId: string,
  branch: string,
  head: string,
): Promise<{ deleted: boolean; status: string }> {
  const a = await gateway.json<RefUpdateAnswer>({
    org,
    method: "POST",
    path: `/_apis/git/repositories/${enc(repoId)}/refs`,
    body: [{ name: `refs/heads/${branch}`, oldObjectId: head, newObjectId: NO_OBJECT }],
    apiVersion: "7.1",
  });
  const r = a.value[0];
  return { deleted: r?.success === true, status: r?.updateStatus ?? "unknown" };
}

interface BranchStatsAnswer {
  value: { name: string; behindCount?: number }[];
}

/**
 * The commits each branch of a repository lacks of `target` (a short branch name), by branch
 * name (API-GIT-5): without `name` one request answers every branch. A row with no count is left
 * out: unknown, never 0.
 */
export async function branchStats(
  gateway: Gateway,
  org: string,
  repoId: string,
  target: string,
): Promise<Map<string, number>> {
  const a = await gateway.json<BranchStatsAnswer>({
    org,
    method: "GET",
    path: `/_apis/git/repositories/${enc(repoId)}/stats/branches`,
    query: {
      "baseVersionDescriptor.version": target,
      "baseVersionDescriptor.versionType": "branch",
    },
    apiVersion: "7.1",
  });
  const behind = new Map<string, number>();
  for (const row of a.value) {
    if (typeof row.behindCount === "number") behind.set(row.name, row.behindCount);
  }
  return behind;
}

/** A commit of a branch (API-GIT-9): no `parents` in this answer. */
export interface BranchCommit {
  commitId: string;
  comment?: string;
  author?: { name?: string; email?: string; date?: string };
  committer?: { name?: string; email?: string; date?: string };
}

/** Commits per page of `branchCommits`. */
export const COMMITS_PAGE = 100;

/**
 * The commits of a branch (a short name) between two dates, both inclusive, newest first
 * (API-GIT-9), paged with `$skip` until a page is shorter than `$top`. A missing branch is a 404
 * (`GitUnresolvableToCommitException`) the gateway throws: the caller treats it as unknown.
 */
export async function branchCommits(
  gateway: Gateway,
  org: string,
  project: string,
  repoId: string,
  branch: string,
  fromDate: string,
  toDate: string,
  top: number = COMMITS_PAGE,
): Promise<BranchCommit[]> {
  const out: BranchCommit[] = [];
  for (let skip = 0; ; skip += top) {
    const a = await gateway.json<ListAnswer<BranchCommit>>({
      org,
      method: "GET",
      path: `/${enc(project)}/_apis/git/repositories/${enc(repoId)}/commits`,
      query: {
        "searchCriteria.itemVersion.version": branch,
        "searchCriteria.itemVersion.versionType": "branch",
        "searchCriteria.fromDate": fromDate,
        "searchCriteria.toDate": toDate,
        "searchCriteria.$top": top,
        "searchCriteria.$skip": skip,
      },
      apiVersion: "7.1",
    });
    out.push(...a.value);
    if (a.value.length < top) return out;
  }
}

/**
 * The files under a folder of a repository, any depth (API-PR-22): `scopePath` is the folder before
 * the first wildcard of a glob. A folder with nothing under it answers 404: no files, not an error.
 * `branch` undefined reads the default branch.
 */
export async function pathExists(
  gateway: Gateway,
  org: string,
  repoId: string,
  scopePath: string,
  branch?: string,
): Promise<string[]> {
  try {
    const a = await gateway.json<{ value?: { path: string; isFolder?: boolean }[] }>({
      org,
      method: "GET",
      path: `/_apis/git/repositories/${enc(repoId)}/items`,
      query: {
        scopePath,
        recursionLevel: "Full",
        ...(branch
          ? { "versionDescriptor.version": branch, "versionDescriptor.versionType": "branch" }
          : {}),
      },
      apiVersion: "7.1",
    });
    return (a.value ?? [])
      .filter((i) => i.isFolder !== true)
      .map((i) => i.path.replace(/^\/+/, ""));
  } catch (e) {
    if (e instanceof AzdoError && e.status === 404) return [];
    throw e;
  }
}

/**
 * The comments of the commits of `source` that `target` lacks, newest first (API-PR-23), for the
 * description of a new pull request. Note the versions: `itemVersion` is the target, `compareVersion`
 * the source.
 */
export async function commitsNotInTarget(
  gateway: Gateway,
  org: string,
  repoId: string,
  target: string,
  source: string,
  top: number = COMMITS_PAGE,
): Promise<string[]> {
  const a = await gateway.json<ListAnswer<{ comment?: string }>>({
    org,
    method: "GET",
    path: `/_apis/git/repositories/${enc(repoId)}/commits`,
    query: {
      "searchCriteria.itemVersion.version": target,
      "searchCriteria.itemVersion.versionType": "branch",
      "searchCriteria.compareVersion.version": source,
      "searchCriteria.compareVersion.versionType": "branch",
      "searchCriteria.$top": top,
    },
    apiVersion: "7.1",
  });
  return a.value.map((c) => c.comment ?? "");
}
