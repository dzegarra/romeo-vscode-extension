import type { PullRequestSectionModel, SidebarViewModel, TabCount } from "../../webview/protocol";

type PrsSection = NonNullable<SidebarViewModel["prs"]>["reviews"];

// The tab counts (010 FR-003, FR-014). A count is shown only when its source is known: an
// unknown or failed source hides its number (never a 0 that claims "nothing waits"). Each tab
// has an accessible name in words.

export interface TabsInput {
  /** The cards of the Work tab after the filters. */
  workCount: number;
  /** The Now queue without clean; undefined when it cannot be counted. */
  queueCount?: number;
  /** The PRs tab model (slice B); the PRs count follows its boxes as shown (020). Absent: no number. */
  prs?: SidebarViewModel["prs"];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function buildTabs(input: TabsInput): SidebarViewModel["tabs"] {
  const work: TabCount = {
    count: input.workCount,
    highlight: false,
    label: `Work, ${plural(input.workCount, "item", "items")}`,
  };

  const q = input.queueCount;
  const now: TabCount =
    q === undefined
      ? { highlight: false, label: "Now" }
      : {
          count: q,
          highlight: q > 0,
          label: q > 0 ? `Now, ${q} need${q === 1 ? "s" : ""} you` : "Now, nothing needs you",
        };

  const count = (s: PrsSection | undefined, pick: (m: PullRequestSectionModel) => number) =>
    s && "cards" in s ? pick(s) : undefined;
  // Only what the PRs tab shows counts (020): optional reviews, drafts and completed PRs the
  // options hide are not in the sections.
  const waiting = count(input.prs?.reviews, (m) => m.cards.length);
  const reviewed = count(input.prs?.reviews, (m) => m.reviewed?.length ?? 0);
  const mine = count(input.prs?.mine, (m) => m.cards.length);
  const parts = [
    ...(waiting ? [`${waiting} to review`] : []),
    ...(reviewed ? [`${reviewed} reviewed`] : []),
    ...(mine ? [`${mine} of yours`] : []),
  ];
  const anyKnown = waiting !== undefined || mine !== undefined;
  const total = (waiting ?? 0) + (reviewed ?? 0) + (mine ?? 0);
  const prs: NonNullable<SidebarViewModel["tabs"]["prs"]> = {
    ...(anyKnown ? { count: total } : {}),
    ...(waiting ? { reviews: waiting } : {}),
    ...(mine ? { mine } : {}),
    highlight: (waiting ?? 0) > 0,
    label: parts.length ? `PRs, ${parts.join(", ")}` : anyKnown ? "PRs, nothing open" : "PRs",
  };
  return { now, work, prs };
}
