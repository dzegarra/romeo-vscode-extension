// The summary of a person's section header (015 US2; TIMELINE-25). Counts in, text out.

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** The user's: "2 need you · 1 asleep"; empty when neither. */
export function userSummary(input: { needYou: number; asleep: number }): string {
  const parts: string[] = [];
  if (input.needYou > 0) parts.push(`${input.needYou} need${input.needYou === 1 ? "s" : ""} you`);
  if (input.asleep > 0) parts.push(`${input.asleep} asleep`);
  return parts.join(" · ");
}

export interface OtherSummaryInput {
  /** The person's display name. */
  name: string;
  /** The user's items that wait on this person's items. */
  blockingYou: readonly number[];
  /** The PRs of this person that wait for the user's review. */
  reviewsForYou: number;
  /** The PRs that wait for this person's review (US3). */
  waitForReview: number;
  /** One of their PRs is open and published, with a reviewer who has not voted. */
  waitingOnReviewers: boolean;
  asleep: number;
}

/** Another person's: up to three of the parts below, in this order; empty when none holds. */
export function otherSummary(i: OtherSummaryInput): string {
  const parts: string[] = [];
  if (i.blockingYou.length) {
    const ids = [...new Set(i.blockingYou)].sort((a, b) => a - b).map((id) => `#${id}`);
    parts.push(`your ${ids.join(", ")} waits on ${i.name}`);
  }
  if (i.reviewsForYou > 0) parts.push(plural(i.reviewsForYou, "review for you", "reviews for you"));
  if (i.waitForReview > 0)
    parts.push(
      i.waitForReview === 1
        ? `1 PR waits for ${i.name}'s review`
        : `${i.waitForReview} PRs wait for ${i.name}'s review`,
    );
  if (i.waitingOnReviewers) parts.push("waiting on reviewers");
  if (i.asleep > 0) parts.push(`${i.asleep} asleep`);
  return parts.slice(0, 3).join(" · ");
}

/** "1 day off", "2 days off" (015 US4); empty for none. */
export function daysOffPart(n: number): string {
  return n > 0 ? plural(n, "day off", "days off") : "";
}

/** The summary with the person's days off after it: "2 need you · 1 day off". */
export function withDaysOff(summary: string, n: number): string {
  return [summary, daysOffPart(n)].filter(Boolean).join(" · ");
}
