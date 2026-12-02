import type { PolicyEvaluation, PullRequestAnswer, PullRequestThread } from "../answers";
import { countApprovals } from "../pullRequests/next";
import {
  MERGE_STRATEGY_POLICY,
  MIN_REVIEWERS_POLICY,
  REQUIRED_REVIEWERS_POLICY,
} from "../pullRequests/status";

// What the card of a PR waiting for my review says besides its urgency (020 story 4). Pure.
// Only from what Azure DevOps reports; policies are told apart by their type id, never by their
// display text (constitution I). Unknown evaluations or threads: no note (II).

const VOTE_APPROVED_WITH_SUGGESTIONS = 5;
const SATISFIED = new Set(["approved", "notApplicable"]);
const OPEN_STATUSES = new Set(["active", "pending", "unknown"]);

/**
 * My approval is the last thing the PR needs (FR-007). True when: the evaluations are known; the PR
 * is active, published and without conflicts; I am a person reviewing it who did not decline nor
 * approve yet; something blocks it and everything that blocks it is a reviewer policy (a broken
 * one, or any other kind, makes it false; "Require a merge strategy" is ignored: it is rejected on
 * every PR until whoever completes it chooses one); every unsatisfied minimum-reviewers policy
 * lacks exactly one approval; every unsatisfied required-reviewers policy waits only for me (a
 * required group that has not voted makes it false).
 */
export function approvalCompletes(
  pr: PullRequestAnswer,
  evaluations: readonly PolicyEvaluation[] | undefined,
  meId: string,
): boolean {
  if (!evaluations || pr.status !== "active" || pr.isDraft === true) return false;
  if (pr.mergeStatus === "conflicts") return false;
  const reviewers = pr.reviewers ?? [];
  const me = reviewers.find((r) => r.id === meId);
  if (!me || me.isContainer === true || me.hasDeclined === true) return false;
  if (me.vote >= VOTE_APPROVED_WITH_SUGGESTIONS) return false;
  const unsatisfied = evaluations.filter(
    (e) =>
      e.configuration.isEnabled &&
      e.configuration.isBlocking &&
      !SATISFIED.has(e.status) &&
      e.configuration.type.id.toLowerCase() !== MERGE_STRATEGY_POLICY,
  );
  if (!unsatisfied.length) return false;
  const pendingRequired = reviewers.filter(
    (r) =>
      r.isRequired === true &&
      r.id !== pr.createdBy.id &&
      r.hasDeclined !== true &&
      r.vote < VOTE_APPROVED_WITH_SUGGESTIONS,
  );
  return unsatisfied.every((e) => {
    if (e.status === "broken") return false;
    switch (e.configuration.type.id.toLowerCase()) {
      case MIN_REVIEWERS_POLICY: {
        const { minimumApproverCount = 1, creatorVoteCounts = false } =
          e.configuration.settings ?? {};
        return minimumApproverCount - countApprovals(pr, creatorVoteCounts) === 1;
      }
      case REQUIRED_REVIEWERS_POLICY:
        return pendingRequired.length === 1 && pendingRequired[0]?.id === meId;
      default:
        return false;
    }
  });
}

/** My open text threads and whether someone answered in any of them. */
export interface MyComments {
  open: number;
  /** In an open thread of mine, someone else wrote after my last comment. */
  answered: boolean;
}

/**
 * My comments still open (FR-007): the text threads whose first comment (not deleted) is mine and
 * whose status is active, pending or unknown. Undefined when the threads are unknown or none is open.
 */
export function myComments(
  threads: readonly PullRequestThread[] | undefined,
  meId: string,
): MyComments | undefined {
  if (!threads) return undefined;
  let open = 0;
  let answered = false;
  for (const t of threads) {
    const comments = (t.comments ?? []).filter(
      (c) => c.commentType === "text" && c.isDeleted !== true,
    );
    const first = (t.comments ?? []).at(0);
    if (!first || first.isDeleted === true || first.commentType !== "text") continue;
    if (first.author?.id !== meId || !OPEN_STATUSES.has(t.status ?? "active")) continue;
    open++;
    const ids = comments.map((c) => c.author?.id);
    const lastOwn = ids.lastIndexOf(meId);
    if (ids.slice(lastOwn + 1).some((id) => id !== meId)) answered = true;
  }
  return open ? { open, answered } : undefined;
}

/**
 * The linked work items whose acceptance criteria the reviewers verify (FR-008): the ones of a
 * requirement or bug type. Unknown type: left out. Once each, in order.
 */
export function workItemsToVerify(
  ids: readonly number[],
  typeOf: (id: number) => string | undefined,
  verifyTypes: ReadonlySet<string>,
): number[] {
  return [
    ...new Set(
      ids.filter((id) => {
        const type = typeOf(id);
        return type !== undefined && verifyTypes.has(type.toLowerCase());
      }),
    ),
  ].sort((a, b) => a - b);
}

/** Auto-complete is set on an active PR: my approval may merge it right away. */
export const autoCompleteNote = (pr: { status: string; autoComplete: boolean }): boolean =>
  pr.status === "active" && pr.autoComplete;
