import type { PolicyEvaluation, PullRequestAnswer, PullRequestThread } from "../answers";
import type { CiStatus } from "../sidebar/inputs";
import { changesRequestedBy } from "./answered";

// The status of a pull request (008 story 1, FR-002, FR-006; research R5): only from what Azure
// DevOps reports (draft flag, merge status, votes, blocking policy evaluations), never from a
// team's conventions.

/** The build validation policy type (API-PR-8). */
export const BUILD_POLICY = "0609b952-1397-4640-95ec-e00a01b2c241";
/** The minimum number of reviewers policy type (API-PR-8). */
export const MIN_REVIEWERS_POLICY = "fa4e907d-c16b-4a4c-9dfa-4906e5d171dd";
/** The required reviewers policy type (API-PR-8). */
export const REQUIRED_REVIEWERS_POLICY = "fd2167ab-b0be-447a-8ec8-39368250530e";
/** The "Require a merge strategy" policy type (API-PR-10): rejected until whoever completes the PR chooses one. */
export const MERGE_STRATEGY_POLICY = "fa4e907d-c16b-4a4c-9dfa-4916e5d171ab";

export type StatusId =
  | "draft"
  | "conflicts"
  | "changesRequested"
  | "ci"
  | "approvals"
  | "policy"
  | "autoComplete"
  | "ready"
  | "completed"
  | "abandoned";

export interface PrStatus {
  statusId: StatusId;
  label: string;
  ci: CiStatus;
  changesRequested: boolean;
  conflicts: boolean;
  nothingBlocks: boolean;
  autoComplete: boolean;
  /** The required approvals: from the reviewers policy, else from the votes (010 track). */
  approvals: Approvals;
}

export type Approvals = "waiting" | "in" | "unknown";

const PASSED = new Set(["approved", "notApplicable"]);
const CI_LABEL: Partial<Record<CiStatus, string>> = {
  failed: "CI failed",
  running: "CI running",
  queued: "CI queued",
  partial: "CI partly failed",
  expired: "CI expired",
};

const isBuild = (e: PolicyEvaluation) => e.configuration.type.id.toLowerCase() === BUILD_POLICY;

/** The CI state from the blocking build evaluations (the worst one wins). */
function ciOf(evaluations: readonly PolicyEvaluation[] | undefined): CiStatus {
  if (!evaluations) return "unknown";
  const builds = evaluations.filter((e) => e.configuration.isEnabled && isBuild(e));
  if (builds.length === 0) return "none";
  const states = builds.map((e): CiStatus => {
    // A run that is out of date (the target moved) waits to be queued again: the evaluation reads
    // "queued" with the old run's id, which is not a run going.
    if (e.context?.isExpired === true && !["rejected", "broken", "running"].includes(e.status))
      return "expired";
    switch (e.status) {
      case "rejected":
      case "broken":
        return "failed";
      case "running":
        return "running";
      case "queued":
        return e.context?.buildId === undefined ? "queued" : "running";
      case "approved":
      case "notApplicable":
        return "succeeded";
      default:
        return "unknown";
    }
  });
  for (const worst of ["failed", "expired", "unknown", "running", "queued"] as const)
    if (states.includes(worst)) return worst;
  return "succeeded";
}

/** Whether the required approvals are in (010 FR-006), never from a team's convention. */
function approvalsOf(
  pr: PullRequestAnswer,
  evaluations: readonly PolicyEvaluation[] | undefined,
): Approvals {
  if (!evaluations) return "unknown";
  const policies = evaluations.filter(
    (e) =>
      e.configuration.isEnabled && e.configuration.type.id.toLowerCase() === MIN_REVIEWERS_POLICY,
  );
  if (policies.length > 0) return policies.every((e) => PASSED.has(e.status)) ? "in" : "waiting";
  // No reviewers policy: someone approved and nobody asked for changes.
  const votes = (pr.reviewers ?? []).map((r) => r.vote);
  return votes.some((v) => v >= 5) && votes.every((v) => v > -5) ? "in" : "waiting";
}

export function prStatus(
  pr: PullRequestAnswer,
  evaluations: readonly PolicyEvaluation[] | undefined,
  /** The PR's threads, when read: they tell an answered -5 (answered.ts). */
  threads?: readonly PullRequestThread[],
): PrStatus {
  const ci = ciOf(evaluations);
  const conflicts = pr.mergeStatus === "conflicts";
  const changesRequested = changesRequestedBy(pr, threads);
  const autoComplete = pr.autoCompleteSetBy !== undefined;
  const approvals = approvalsOf(pr, evaluations);
  const base = {
    ci,
    changesRequested,
    conflicts,
    autoComplete,
    nothingBlocks: false,
    approvals,
  };

  if (pr.status === "abandoned") return { ...base, statusId: "abandoned", label: "Abandoned" };
  if (pr.status === "completed") return { ...base, statusId: "completed", label: "Completed" };
  if (pr.isDraft) return { ...base, statusId: "draft", label: "Draft" };
  if (conflicts) return { ...base, statusId: "conflicts", label: "Conflicts" };
  if (changesRequested)
    return { ...base, statusId: "changesRequested", label: "Changes requested" };

  // The API lists evaluations in no meaningful order, so they are ranked: rejected ones first,
  // then builds, then the rest (seen on Agile's playground, where a waiting reviewer policy came
  // before a failed or running build).
  const rank = (e: PolicyEvaluation) =>
    e.status === "rejected" || e.status === "broken" ? 0 : isBuild(e) ? 1 : 2;
  const blocking = (evaluations ?? [])
    .filter(
      (e) =>
        e.configuration.isEnabled &&
        e.configuration.isBlocking &&
        !PASSED.has(e.status) &&
        // Rejected until whoever completes the PR chooses a strategy: never the status (021 FR-012).
        e.configuration.type.id.toLowerCase() !== MERGE_STRATEGY_POLICY,
    )
    .sort((a, b) => rank(a) - rank(b));
  const first = blocking[0];
  if (first) {
    if (isBuild(first)) return { ...base, statusId: "ci", label: CI_LABEL[ci] ?? "CI" };
    if (first.configuration.type.id.toLowerCase() === MIN_REVIEWERS_POLICY)
      return { ...base, statusId: "approvals", label: "Waiting for approval" };
    return {
      ...base,
      statusId: "policy",
      label: first.configuration.type.displayName ?? "Policy",
    };
  }
  const nothingBlocks = evaluations !== undefined && pr.mergeStatus === "succeeded";
  return autoComplete
    ? { ...base, nothingBlocks, statusId: "autoComplete", label: "Will complete automatically" }
    : { ...base, nothingBlocks, statusId: "ready", label: "Ready to complete" };
}
