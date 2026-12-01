import type { PolicyEvaluation } from "../answers";
import type { BuildLite } from "../team/pullRequests";

// The run "Open last CI run" opens (017 FR-012). Pure; the runs are the ones already held for the
// PR (API-BLD-2), never a new request.

const queuedAt = (b: BuildLite): number => Date.parse(b.queueTime ?? "") || 0;

const later = (a: BuildLite, b: BuildLite): BuildLite =>
  queuedAt(b) > queuedAt(a) || (queuedAt(b) === queuedAt(a) && b.id > a.id) ? b : a;

const latestOf = (runs: readonly BuildLite[]): BuildLite | undefined =>
  runs.length > 0 ? runs.reduce(later) : undefined;

/**
 * The latest run; among the runs of its push (same merge commit) a failed one first, so the
 * entry leads to what needs a look. None: the PR has no run.
 */
export function runToOpen(runs: readonly BuildLite[]): BuildLite | undefined {
  const latest = latestOf(runs);
  if (!latest) return undefined;
  const ofPush =
    latest.sourceVersion === undefined
      ? [latest]
      : runs.filter((b) => b.sourceVersion === latest.sourceVersion);
  return latestOf(ofPush.filter((b) => b.result === "failed")) ?? latest;
}

/**
 * The build the sidebar opens when no team run is held (019b FR-006): among the evaluations that
 * name a build (`context.buildId`, never the policy type), a rejected one first, then the highest
 * build id. None names a build (a draft's has none yet): undefined.
 */
export function policyRunToOpen(evaluations: readonly PolicyEvaluation[]): number | undefined {
  const ids = (list: readonly PolicyEvaluation[]): number[] =>
    list.flatMap((e) => (e.context?.buildId !== undefined ? [e.context.buildId] : []));
  const rejected = ids(evaluations.filter((e) => e.status === "rejected"));
  const all = rejected.length > 0 ? rejected : ids(evaluations);
  return all.length > 0 ? Math.max(...all) : undefined;
}
