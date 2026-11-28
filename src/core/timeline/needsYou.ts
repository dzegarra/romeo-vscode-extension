import type { PullRequestAnswer } from "../answers";
import { isWaitingForMe } from "../reviews/reviews";
import type { PrStatus } from "../pullRequests/status";

// Which pull requests need the user (014 FR-012): one that waits for their review (009), or
// their own with failed CI, conflicts or changes requested (008). Only what Azure DevOps reports.

export type NeedsYouReason = "review" | "ci" | "conflicts" | "changesRequested";

export const NEEDS_YOU_TEXT: Readonly<Record<NeedsYouReason, string>> = {
  review: "Waiting for your review",
  ci: "CI failed",
  conflicts: "Has conflicts",
  changesRequested: "Changes requested",
};

/** Why the PR needs the user, or undefined when it does not (closed and draft PRs never do). */
export function prNeedsYou(
  pr: PullRequestAnswer,
  meId: string,
  status: Pick<PrStatus, "ci" | "conflicts" | "changesRequested">,
): NeedsYouReason | undefined {
  if (pr.status !== "active" || pr.isDraft) return undefined;
  if (pr.createdBy.id !== meId) return isWaitingForMe(pr, meId) ? "review" : undefined;
  if (status.conflicts) return "conflicts";
  if (status.changesRequested) return "changesRequested";
  if (status.ci === "failed") return "ci";
  return undefined;
}
