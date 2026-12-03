import type { ListAnswer } from "../../core/answers";
import type { TimelineRecord } from "../../core/pullRequests/ciLog";
import type { Gateway } from "../gateway";

// Build endpoints (008 story 4), no logic. Read on demand only.

const enc = encodeURIComponent;

/** A build as the PR activity needs it (API-BLD-2). */
export interface PrBuild {
  id: number;
  buildNumber?: string;
  status?: string;
  result?: string;
  reason?: string;
  queueTime?: string;
  startTime?: string;
  finishTime?: string;
  sourceVersion?: string;
  /** `refs/pull/{prId}/merge` for a PR build (API-BLD-8). */
  sourceBranch?: string;
  definition?: { id: number; name: string };
  _links?: { web?: { href: string } };
}

/** The builds of a PR's merge ref (API-BLD-2), as the server answers. */
export async function prBuilds(
  gateway: Gateway,
  org: string,
  project: string,
  prId: number,
): Promise<PrBuild[]> {
  const a = await gateway.json<ListAnswer<PrBuild>>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/build/builds`,
    query: { branchName: `refs/pull/${prId}/merge` },
    apiVersion: "7.1",
  });
  return a.value;
}

/**
 * The builds of every PR of a project queued since `minTime`, newest first (API-BLD-8): one read
 * instead of one per PR. A page cut by `top` loses the oldest builds.
 */
export async function projectPrBuilds(
  gateway: Gateway,
  org: string,
  project: string,
  minTime: string,
  top: number,
): Promise<PrBuild[]> {
  const a = await gateway.json<ListAnswer<PrBuild>>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/build/builds`,
    query: { reasonFilter: "pullRequest", queryOrder: "queueTimeDescending", minTime, $top: top },
    apiVersion: "7.1",
  });
  return a.value;
}

/** The timeline of a build (API-BLD-5). */
export async function buildTimeline(
  gateway: Gateway,
  org: string,
  project: string,
  buildId: number,
): Promise<TimelineRecord[]> {
  const a = await gateway.json<{ records?: TimelineRecord[] }>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/build/builds/${buildId}/timeline`,
    apiVersion: "7.1",
  });
  return a.records ?? [];
}

/** The number of lines of one log (API-BLD-6). */
export async function buildLogLineCount(
  gateway: Gateway,
  org: string,
  project: string,
  buildId: number,
  logId: number,
): Promise<number | undefined> {
  const a = await gateway.json<ListAnswer<{ id: number; lineCount?: number }>>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/build/builds/${buildId}/logs`,
    apiVersion: "7.1",
  });
  return a.value.find((l) => l.id === logId)?.lineCount;
}

/**
 * Lines `startLine` to `endLine` of a log, both inclusive and 1-based, joined by newlines
 * (API-BLD-6). The gateway asks for JSON, and then the server answers `{ count, value: [line] }`
 * (without it, plain text); a range past the end is an empty list.
 */
export async function buildLogLines(
  gateway: Gateway,
  org: string,
  project: string,
  buildId: number,
  logId: number,
  startLine: number,
  endLine: number,
): Promise<string> {
  const a = await gateway.json<ListAnswer<string>>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/build/builds/${buildId}/logs/${logId}`,
    query: { startLine, endLine },
    apiVersion: "7.1",
  });
  return a.value.join("\n");
}

/** A run as the CI areas need it (API-BLD-9 to 12): a PR build plus who queued it. */
export interface CiBuild extends PrBuild {
  /** `ci.message` of a push run: "Merged PR 7: …" after a merge (API-BLD-12). */
  triggerInfo?: Record<string, string>;
  requestedFor?: { displayName?: string; id?: string; uniqueName?: string };
}

/** Builds per `buildIds` read: far below the URL limit (API-BLD-10: 425 ids answer, 426 do not). */
export const BUILD_IDS_CHUNK = 100;

/**
 * The runs of one branch, every reason, newest first (API-BLD-9). `branch` is the full ref
 * (`refs/heads/main`). A missing branch or no runs answers 200 with none: an empty list.
 */
export async function branchBuilds(
  gateway: Gateway,
  org: string,
  project: string,
  repositoryId: string,
  branch: string,
  minTime: string,
  top: number,
  /** A past sprint's lane reads the runs queued up to its end. */
  maxTime?: string,
): Promise<CiBuild[]> {
  const a = await gateway.json<ListAnswer<CiBuild>>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/build/builds`,
    query: {
      repositoryId,
      repositoryType: "TfsGit",
      branchName: branch,
      minTime,
      ...(maxTime ? { maxTime } : {}),
      $top: top,
      queryOrder: "queueTimeDescending",
    },
    apiVersion: "7.1",
  });
  return a.value;
}

/**
 * Builds by id, in chunks of 100 (API-BLD-10). The server does not keep the order asked and
 * leaves out an id it does not know, so the result may be shorter.
 */
export async function buildsByIds(
  gateway: Gateway,
  org: string,
  project: string,
  ids: readonly number[],
): Promise<CiBuild[]> {
  const out: CiBuild[] = [];
  for (let i = 0; i < ids.length; i += BUILD_IDS_CHUNK) {
    const a = await gateway.json<ListAnswer<CiBuild>>({
      org,
      method: "GET",
      path: `/${enc(project)}/_apis/build/builds`,
      query: { buildIds: ids.slice(i, i + BUILD_IDS_CHUNK).join(",") },
      apiVersion: "7.1",
    });
    out.push(...a.value);
  }
  return out;
}

/**
 * Succeeded PR runs of the given pipelines, newest finish first (API-BLD-11), several pipelines
 * in one read; the usual duration is `finishTime - startTime`.
 */
export async function succeededPrBuilds(
  gateway: Gateway,
  org: string,
  project: string,
  definitionIds: readonly number[],
  top: number,
): Promise<CiBuild[]> {
  if (definitionIds.length === 0) return [];
  const a = await gateway.json<ListAnswer<CiBuild>>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/build/builds`,
    query: {
      definitions: definitionIds.join(","),
      reasonFilter: "pullRequest",
      resultFilter: "succeeded",
      statusFilter: "completed",
      queryOrder: "finishTimeDescending",
      $top: top,
    },
    apiVersion: "7.1",
  });
  return a.value;
}

async function reasonBuilds(
  gateway: Gateway,
  org: string,
  project: string,
  reason: string,
  minTime: string,
  top: number,
): Promise<CiBuild[]> {
  const a = await gateway.json<ListAnswer<CiBuild>>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/build/builds`,
    query: { reasonFilter: reason, minTime, queryOrder: "queueTimeDescending", $top: top },
    apiVersion: "7.1",
  });
  return a.value;
}

/**
 * Manual runs of a project since `minTime` (API-BLD-12). `sourceBranch` may be a branch or
 * `refs/pull/{id}/merge`: the caller filters by branch.
 */
export function manualBuilds(
  gateway: Gateway,
  org: string,
  project: string,
  minTime: string,
  top: number,
): Promise<CiBuild[]> {
  return reasonBuilds(gateway, org, project, "manual", minTime, top);
}

/** Runs started by a push (`individualCI`) since `minTime` (API-BLD-12); filter by branch in code. */
export function pushBuilds(
  gateway: Gateway,
  org: string,
  project: string,
  minTime: string,
  top: number,
): Promise<CiBuild[]> {
  return reasonBuilds(gateway, org, project, "individualCI", minTime, top);
}
