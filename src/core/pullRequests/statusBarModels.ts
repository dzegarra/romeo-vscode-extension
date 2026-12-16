import { reviewClock, reviewUrgency, timeLeftMs, type ReviewUrgency } from "../reviews/clock";
import { markOf, needsMeReasons, type NeedsMeReason, type PrEvent, type PrSignals } from "./events";
import type { PrInput } from "./events";

// The two status bar items of 052 (FR-012), ported from the old `myPullRequestsItem` and
// `describeReviewStatusBar`: what to write, never how to draw it. Pure: they read the poll's
// results (what the sidebar already holds), no request.

/** What the models read of one polled PR (`PrPollResult` of the events store). */
export interface PrStatusInput {
  input: PrInput;
  /** Events against the card baseline: what the card still notes. */
  card: PrSignals;
}

export type StatusBackground = "error" | "warning";

export interface StatusBarItemModel {
  text: string;
  background?: StatusBackground;
  /** Bold first line of the tooltip. */
  title: string;
  /** One line per PR, most urgent first. */
  lines: string[];
}

const ERROR_REASONS = new Set<NeedsMeReason["kind"]>(["rejected", "conflicts", "ciFailed"]);

const names = (n: string[]) => n.join(", ");
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function reasonText(r: NeedsMeReason): string {
  switch (r.kind) {
    case "rejected":
      return `Rejected (${names(r.names)})`;
    case "waitingForAuthor":
      return `Waiting for author (${names(r.names)})`;
    case "conflicts":
      return "Conflicts";
    case "ciFailed":
      return "CI failed";
    case "ciPartial":
      return "CI partially succeeded";
    case "unresolved":
      return plural(r.count, "unresolved comment", "unresolved comments");
  }
}

const leftText = (ms: number): string => {
  const abs = Math.abs(ms);
  const hours = Math.floor(abs / 3_600_000);
  const text =
    hours < 1
      ? `${Math.floor(abs / 60_000)} min`
      : hours < 24
        ? `${hours} h`
        : hours % 24
          ? `${Math.floor(hours / 24)} d ${hours % 24} h`
          : `${hours / 24} d`;
  return text;
};

/** A 052 event in a few words, for a tooltip line. */
export function eventText(e: PrEvent): string {
  switch (e.kind) {
    case "newComments":
      return plural(e.count, "new comment", "new comments");
    case "openCount":
      return `Open comments ${e.from} → ${e.to}`;
    case "reopened":
      return `${plural(e.count, "comment", "comments")} reopened`;
    case "vote":
      return e.votes
        .map(
          (v) =>
            `${v.name} ${v.vote >= 10 ? "approved" : v.vote <= -10 ? "rejected" : v.vote < 0 ? "is waiting for you" : v.vote > 0 ? "approved with suggestions" : "reset their vote"}`,
        )
        .join(", ");
    case "reviewers":
      return plural(e.changes.length, "reviewer change", "reviewer changes");
    case "replied":
      return `New replies in ${plural(e.count, "of your comment", "of your comments")}`;
    case "resolved":
      return `${plural(e.count, "of your comment", "of your comments")} resolved`;
    case "newCommits":
      return "New commits";
    case "readyToMerge":
      return "Ready to merge";
    case "merged":
      return "Merged";
    case "requested":
      return e.required ? "Review requested" : "Optional review requested";
    case "dueSoon":
      return `Due in ${leftText(e.leftMs)}`;
    case "overdue":
      return `Overdue by ${leftText(e.leftMs)}`;
  }
}

const eventsOf = (s: PrSignals): string[] => s.events.map(eventText);
const mine = (r: PrStatusInput) => r.input.pr.createdBy.id === r.input.meId;
const label = (r: PrStatusInput) => `!${r.input.pr.pullRequestId}`;

/** "$(git-pull-request) N need you · $(git-merge) R ready"; undefined (hidden) when both are 0. */
export function myPullRequestsItem(
  results: readonly PrStatusInput[],
): StatusBarItemModel | undefined {
  const rows = results
    .filter((r) => mine(r) && r.input.pr.status === "active")
    .map((r) => ({
      r,
      reasons: needsMeReasons(r.input),
      ready: needsMeReasons(r.input).length === 0 && markOf(r.input, "").ready,
    }))
    .filter((x) => x.reasons.length > 0 || x.ready);
  const needing = rows.filter((x) => x.reasons.length > 0);
  const ready = rows.filter((x) => x.reasons.length === 0);
  if (!rows.length) return undefined;

  const parts = [
    ...(needing.length ? [`$(git-pull-request) ${needing.length} need you`] : []),
    ...(ready.length
      ? [`$(git-merge) ${ready.length}${needing.length ? " ready" : " ready to merge"}`]
      : []),
  ];
  const reasons = needing.flatMap((x) => x.reasons);
  const background: StatusBackground | undefined = !reasons.length
    ? undefined
    : reasons.some((r) => ERROR_REASONS.has(r.kind))
      ? "error"
      : "warning";
  const order = (x: (typeof rows)[number]) =>
    Math.min(
      ...x.reasons.map((r) =>
        [
          "rejected",
          "waitingForAuthor",
          "conflicts",
          "ciFailed",
          "ciPartial",
          "unresolved",
        ].indexOf(r.kind),
      ),
    );
  const lines = [...needing.sort((a, b) => order(a) - order(b)), ...ready].map((x) =>
    [
      `${label(x.r)} ${x.r.input.pr.title}`,
      x.reasons.length ? x.reasons.map(reasonText).join(" · ") : "Ready to merge",
      ...eventsOf(x.r.card),
    ].join(" · "),
  );
  return {
    text: parts.join(" · "),
    ...(background ? { background } : {}),
    title: [
      needing.length
        ? `${plural(needing.length, "pull request needs", "pull requests need")} you`
        : "",
      ready.length ? `${ready.length} ready to merge` : "",
    ]
      .filter(Boolean)
      .join(", "),
    lines,
  };
}

const URGENCY_ICON: Record<ReviewUrgency, string> = {
  overdue: "$(error)",
  dueSoon: "$(warning)",
  fresh: "$(git-pull-request)",
};

/** "N to review" with the most urgent one's icon and colour; undefined (hidden) at 0. */
export function reviewsItem(results: readonly PrStatusInput[]): StatusBarItemModel | undefined {
  const rows = results
    .filter((r) => !mine(r) && r.card.states.includes("toReview"))
    .map((r) => {
      const { pr, meId, review } = r.input;
      const required = pr.reviewers?.find((v) => v.id === meId)?.isRequired === true;
      const clock =
        review && required && review.rules.overdueAfterDays > 0
          ? reviewClock({
              ...review.rules,
              publishedAt: review.publishedAt,
              required,
              now: review.now,
              ...(r.input.ci ? { ci: r.input.ci } : {}),
            })
          : undefined;
      const urgency: ReviewUrgency = clock
        ? reviewUrgency(review!.publishedAt, review!.now, review!.rules)
        : "fresh";
      const left = clock ? timeLeftMs(review!.publishedAt, review!.now, review!.rules) : Infinity;
      return { r, clock, urgency, left };
    })
    .sort((a, b) => a.left - b.left);
  const first = rows[0];
  if (!first) return undefined;
  const background: StatusBackground | undefined =
    first.urgency === "overdue" ? "error" : first.urgency === "dueSoon" ? "warning" : undefined;
  return {
    text: `${URGENCY_ICON[first.urgency]} ${rows.length} to review`,
    ...(background ? { background } : {}),
    title: `${plural(rows.length, "pull request", "pull requests")} waiting for your review`,
    lines: rows.map((x) =>
      [
        `${URGENCY_ICON[x.urgency]} ${label(x.r)} ${x.r.input.pr.createdBy.displayName}: ${x.r.input.pr.title}`,
        ...(x.clock ? [x.clock.short] : []),
        ...eventsOf(x.r.card),
      ].join(" · "),
    ),
  };
}
