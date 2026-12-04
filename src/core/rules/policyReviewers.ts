// The branch policy reviewer check (025 FR-013): the reviewers who can still approve against the
// highest minimum of the target's blocking "Minimum number of reviewers" policy. Pure, over what the
// policy evaluations of 020 carry (API-PR-21): no request. Unknown input is silent (constitution II).

import type { PolicyEvaluation } from "../answers";
import { MIN_REVIEWERS_POLICY } from "../pullRequests/status";

export interface PolicyReviewer {
  id: string;
  hasDeclined?: boolean;
  /** A group: it may bring several approvers, so the count is not decidable. */
  isContainer?: boolean;
}

export interface PolicyReviewerInput {
  authorId: string;
  reviewers: readonly PolicyReviewer[];
  /** Undefined: not read. */
  evaluations: readonly PolicyEvaluation[] | undefined;
}

export interface Shortfall {
  /** Reviewers still to add. */
  missing: number;
  /** The policy's minimum number of approvals. */
  min: number;
}

/** Fewer reviewers than the policy's minimum; undefined with no such policy, unread settings, a group or the minimum met. */
export function policyShortfall(input: PolicyReviewerInput): Shortfall | undefined {
  const policies = (input.evaluations ?? []).filter(
    (e) =>
      e.configuration.isEnabled &&
      e.configuration.isBlocking &&
      e.configuration.type.id.toLowerCase() === MIN_REVIEWERS_POLICY &&
      typeof e.configuration.settings?.minimumApproverCount === "number",
  );
  if (policies.length === 0) return undefined;
  if (input.reviewers.some((r) => r.isContainer === true)) return undefined;
  const top = policies.reduce((a, b) =>
    (b.configuration.settings?.minimumApproverCount ?? 0) >
    (a.configuration.settings?.minimumApproverCount ?? 0)
      ? b
      : a,
  );
  const min = top.configuration.settings?.minimumApproverCount ?? 0;
  const creatorCounts = top.configuration.settings?.creatorVoteCounts === true;
  const counted = input.reviewers.filter(
    (r) => r.hasDeclined !== true && (creatorCounts || r.id !== input.authorId),
  ).length;
  const missing = min - counted;
  return missing > 0 ? { missing, min } : undefined;
}
