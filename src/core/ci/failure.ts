import type { PolicyEvaluation } from "../answers";
import type { TimelineRecord } from "../pullRequests/ciLog";
import { BUILD_POLICY } from "../pullRequests/status";

// Why a CI run failed, for the PR card (021 FR-007): pure. Port of the old `failedTaskOf` and
// `firstErrorLine` (OLD/src/ci/runDetails.ts), on the API-BLD-5 timeline.

const MAX_ERROR_LENGTH = 140;
// The escape character is what the colour codes start with (Azure DevOps may replace it with a space).
// oxlint-disable-next-line no-control-regex
const ANSI = /(?:\u001b|\s)?\[\d+(?:;\d+)*m/g;

/**
 * The task to blame: the first failed step record by `order`, ignoring the ones that publish results
 * ("Publish…": they fail by themselves now and then) unless nothing else failed.
 */
// A pipeline step's record type in the build timeline (API-BLD-5), not a work item type.
const STEP_RECORD = "task";

export function failedTaskOf(records: readonly TimelineRecord[]): TimelineRecord | undefined {
  const failed = records
    .filter((r) => r.type.toLowerCase() === STEP_RECORD && r.result === "failed")
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  return failed.find((r) => !r.name.startsWith("Publish")) ?? failed[0];
}

/** The first meaningful line of an error message: short, no colour codes. */
export function firstMessageLine(message: string | undefined): string {
  const line =
    (message ?? "")
      .replace(ANSI, "")
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+/g, " ").trim())
      .find(Boolean) ?? "";
  return line.length > MAX_ERROR_LENGTH ? `${line.slice(0, MAX_ERROR_LENGTH - 1)}…` : line;
}

/** "Failed at {step}" with the step's error line as its tip; undefined when no task failed. */
export function failureOf(
  records: readonly TimelineRecord[],
): { text: string; tip: string } | undefined {
  const task = failedTaskOf(records);
  if (!task) return undefined;
  const text = `Failed at ${task.name}`;
  const error = task.issues?.find((i) => i.type === "error" && firstMessageLine(i.message));
  return { text, tip: error ? firstMessageLine(error.message) : text };
}

/** "Failed: {test}" with the first line of its error as the tip (021 FR-007: the failing test, as the old card's list). */
export function testFailureOf(test: { name: string; error?: string }): {
  text: string;
  tip: string;
} {
  const text = `Failed: ${test.name}`;
  return { text, tip: firstMessageLine(test.error) || text };
}

/**
 * The last run of the PR's build policy that has ended, with whether it failed: the highest build
 * id among the enabled build evaluations that are approved or failed (not queued, running, expired
 * or not applicable). Undefined when none.
 */
export function finishedRunOf(
  evaluations: readonly PolicyEvaluation[],
): { buildId: number; failed: boolean } | undefined {
  let last: { buildId: number; failed: boolean } | undefined;
  for (const e of evaluations) {
    const buildId = e.context?.buildId;
    if (
      buildId === undefined ||
      !e.configuration.isEnabled ||
      e.configuration.type.id.toLowerCase() !== BUILD_POLICY
    )
      continue;
    const failed = e.status === "rejected" || e.status === "broken";
    if (!failed && e.status !== "approved") continue;
    if (!last || buildId > last.buildId) last = { buildId, failed };
  }
  return last;
}
