import type { PolicyEvaluation } from "../answers";
import { BUILD_POLICY } from "./status";

// Why the CI failed (008 story 4, FR-005): pure. From the failed build evaluation of a PR to the
// failed task of its timeline and the window of its log around the first error (API-PR-3,
// API-BLD-5, API-BLD-6). Read on demand only; the sidebar never reads a log.

/** One record of `GET {project}/_apis/build/builds/{id}/timeline` (API-BLD-5), what we read. */
export interface TimelineRecord {
  id: string;
  parentId: string | null;
  /** The kind of record: a stage, a phase, a job, a step, a checkpoint. */
  type: string;
  name: string;
  order: number | null;
  state?: string;
  /** `succeeded`, `failed`, `skipped`, `canceled`… */
  result: string | null;
  log: { id: number } | null;
  issues?: { type: string; message?: string; data?: { logFileLineNumber?: string } }[];
}

/** Lines before the first error that the document shows. */
export const LINES_BEFORE_ERROR = 50;
/** The tail or head shown when the task names no error line. */
export const FALLBACK_LINES = 100;

/** The build of the first failed build evaluation of a PR (a build policy with a build id). */
export function failedBuildId(evaluations: readonly PolicyEvaluation[]): number | undefined {
  return evaluations.find(
    (e) =>
      e.configuration.isEnabled &&
      e.configuration.type.id.toLowerCase() === BUILD_POLICY &&
      (e.status === "rejected" || e.status === "broken") &&
      e.context?.buildId !== undefined,
  )?.context?.buildId;
}

/**
 * The step that broke the run: the first failed record (by `order`) that has a log and has no
 * failed record under it. The stage, phase and job above it failed too, but only because of it
 * (API-BLD-5).
 */
export function failedTask(records: readonly TimelineRecord[]): TimelineRecord | undefined {
  const failed = records.filter((r) => r.result === "failed");
  const parents = new Set(failed.map((r) => r.parentId));
  return failed
    .filter((r) => r.log !== null && !parents.has(r.id))
    .sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity))[0];
}

/** The log line (1-based) of the first error issue of a task, when it names one. */
export function firstErrorLine(task: Pick<TimelineRecord, "issues">): number | undefined {
  for (const i of task.issues ?? []) {
    if (i.type !== "error") continue;
    const n = Number(i.data?.logFileLineNumber);
    if (Number.isInteger(n) && n > 0) return n;
  }
  return undefined;
}

/**
 * The lines to ask for (`startLine`, `endLine`, both inclusive, 1-based; API-BLD-6): the 50 lines
 * before the first error line and that line; else the last lines of the log when its length is
 * known, else the first ones.
 */
export function logWindow(
  errorLine: number | undefined,
  lineCount: number | undefined,
): { startLine: number; endLine: number } {
  if (errorLine !== undefined)
    return { startLine: Math.max(1, errorLine - LINES_BEFORE_ERROR), endLine: errorLine };
  if (lineCount !== undefined && lineCount > 0)
    return { startLine: Math.max(1, lineCount - FALLBACK_LINES + 1), endLine: lineCount };
  return { startLine: 1, endLine: FALLBACK_LINES };
}

const STAMP = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z /;

/** The text of the read-only document: the timestamps are dropped, the error lines marked. */
export function ciDocument(o: {
  prId: number;
  buildId: number;
  task: Pick<TimelineRecord, "name" | "issues">;
  startLine: number;
  text: string;
}): string {
  const lines = o.text.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n");
  const errors = (o.task.issues ?? [])
    .filter((i) => i.type === "error" && i.message)
    .map((i) => i.message as string);
  return [
    `Pull request !${o.prId}: build ${o.buildId} failed at the step "${o.task.name}".`,
    ...errors.map((m) => `Error: ${m}`),
    `Log lines ${o.startLine} to ${o.startLine + lines.length - 1}:`,
    "",
    ...lines.map((l) => l.replace(STAMP, "")),
    "",
  ].join("\n");
}
