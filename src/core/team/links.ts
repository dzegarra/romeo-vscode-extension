import type { PullRequestAnswer } from "../answers";
import { isWaitingForMe } from "../reviews/reviews";

// What links another person's row to the user, written after the bar (015 US2; TIMELINE-23,
// BOARD-28): "your review 5 h" on the item, "<name> waits" on the PR row (the author waits for the
// user's review), "your #N waits on it" (the user's work waits for this item). Only what the
// answers say: no review, no text. Moments come as arguments: nothing here reads the clock.

const HOUR_MS = 3_600_000;

/** "<1 h", "5 h" (under two days), then "3 d". */
export function waitText(sinceMs: number, nowMs: number): string {
  const hours = Math.floor(Math.max(0, nowMs - sinceMs) / HOUR_MS);
  if (hours < 1) return "<1 h";
  return hours < 48 ? `${hours} h` : `${Math.floor(hours / 24)} d`;
}

/** The PR waits for the user's vote (009). */
export const waitsForUser = (pr: PullRequestAnswer, userId: string): boolean =>
  !!userId && isWaitingForMe(pr, userId);

/** How a link text reads: "link" when only the user's work waits on the item, else "need". */
export const linkTone = (text: string): "need" | "link" =>
  text.startsWith("your #") ? "link" : "need";

/** On a PR row: "<author> waits" when the PR waits for the user's review. */
export function prLinkText(input: { pr: PullRequestAnswer; userId: string }): string | undefined {
  return waitsForUser(input.pr, input.userId)
    ? `${input.pr.createdBy.displayName} waits`
    : undefined;
}

export interface ItemLinkInput {
  /** The PRs of the item and of its tasks, as read. */
  prs: readonly PullRequestAnswer[];
  userId: string;
  nowMs: number;
  /** The user's items that wait on this one (open predecessors). */
  waitedOnBy: readonly number[];
}

/** On an item row: "your review 5 h" and "your #3, #7 waits on it", when they hold. */
export function itemLinkText(input: ItemLinkInput): string | undefined {
  const parts: string[] = [];
  const since = input.prs
    .filter((p) => waitsForUser(p, input.userId))
    .map((p) => Date.parse(p.creationDate))
    .filter((t) => !Number.isNaN(t));
  if (since.length) parts.push(`your review ${waitText(Math.min(...since), input.nowMs)}`);
  if (input.waitedOnBy.length) {
    const ids = [...new Set(input.waitedOnBy)].sort((a, b) => a - b).map((id) => `#${id}`);
    parts.push(`your ${ids.join(", ")} waits on it`);
  }
  return parts.length ? parts.join(" · ") : undefined;
}
