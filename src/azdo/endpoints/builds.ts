import type { ListAnswer } from "../../core/answers";
import type { TimelineRecord } from "../../core/pullRequests/ciLog";
import type { Gateway } from "../gateway";

// Build endpoints (008 story 4), no logic. Read on demand only.

const enc = encodeURIComponent;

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
