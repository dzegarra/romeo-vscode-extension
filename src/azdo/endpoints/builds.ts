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
