import type { SidebarViewModel, TabCount } from "../../webview/protocol";
import { splitOptional } from "../reviews/clock";
import { valueOf, type PullRequestFacts, type ReviewFacts } from "./inputs";

// The tab counts (010 FR-003, FR-014). A count is shown only when its source is known: an
// unknown or failed source hides its number (never a 0 that claims "nothing waits"). Each tab
// has an accessible name in words.

export interface TabsInput {
  /** The cards of the Work tab after the filters. */
  workCount: number;
  /** The Now queue without clean; undefined when it cannot be counted. */
  queueCount?: number;
  pullRequests: PullRequestFacts;
  reviews: ReviewFacts;
  /** The reviews box shows the optional reviews too (020 FR-005); the count follows the box. */
  includeOptional?: boolean;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function buildTabs(input: TabsInput): SidebarViewModel["tabs"] {
  const work: TabCount = {
    count: input.workCount,
    highlight: false,
    label: `Work, ${plural(input.workCount, "item", "items")}`,
  };
  const { reviews, pullRequests } = input;

  const q = input.queueCount;
  const now: TabCount =
    q === undefined
      ? { highlight: false, label: "Now" }
      : {
          count: q,
          highlight: q > 0,
          label: q > 0 ? `Now, ${q} need${q === 1 ? "s" : ""} you` : "Now, nothing needs you",
        };

  const waitingAll = valueOf(reviews.waiting);
  const waiting = waitingAll
    ? splitOptional(waitingAll, input.includeOptional ?? false).shown.length
    : undefined;
  const mine = valueOf(pullRequests.mine)?.filter((p) => p.status === "active").length;
  const parts = [
    ...(waiting ? [`${waiting} to review`] : []),
    ...(mine ? [`${mine} of yours`] : []),
  ];
  const anyKnown = waiting !== undefined || mine !== undefined;
  const total = (waiting ?? 0) + (mine ?? 0);
  const prs: NonNullable<SidebarViewModel["tabs"]["prs"]> = {
    ...(anyKnown ? { count: total } : {}),
    ...(waiting ? { reviews: waiting } : {}),
    ...(mine ? { mine } : {}),
    highlight: (waiting ?? 0) > 0,
    label: parts.length ? `PRs, ${parts.join(", ")}` : anyKnown ? "PRs, nothing open" : "PRs",
  };
  return { now, work, prs };
}
