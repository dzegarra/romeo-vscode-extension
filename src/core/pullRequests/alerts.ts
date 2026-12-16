import type { PrPollResult } from "../../store/prEventsStore";
import type { DigestEvent, PrEvent, PrSignals, StateKind } from "./events";
import { routePr, type Kind } from "./routing";

// What a poll says (052 FR-010, FR-011): each PR's events and states split by `routePr` into the
// notifications to show and the lines of the badge. Pure: the host shows them.

/** One notification line of a PR (the shape `PrNotifier.notify` takes). */
export interface AlertNotification {
  kind: string;
  prKey: string;
  text: string;
  sourceCommit?: string;
  deletable?: boolean;
  inOpenRepo?: boolean;
}

export interface BadgeLine {
  prKey: string;
  line: string;
}

export interface PollAlerts {
  notifications: AlertNotification[];
  /** One entry per PR that holds a badge-routed event or state. */
  badge: BadgeLine[];
}

type Item = PrEvent | { kind: StateKind };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const hours = (ms: number): string => {
  const h = Math.max(1, Math.round(Math.abs(ms) / 3_600_000));
  return `${h} h`;
};

/** The words of one item: "2 new comments". */
export function phraseOf(item: Item): string {
  switch (item.kind) {
    case "newComments":
      return plural(item.count, "new comment", "new comments");
    case "openCount":
      return `open comments ${item.from} → ${item.to}`;
    case "reopened":
      return `${plural(item.count, "comment", "comments")} reopened`;
    case "vote":
      return item.votes.length === 1 ? `${item.votes[0]?.name ?? ""} voted` : "new votes";
    case "reviewers":
      return "reviewers changed";
    case "replied":
      return `new replies in ${item.count} of your comments`;
    case "resolved":
      return `${item.count} of your comments resolved`;
    case "newCommits":
      return "new commits";
    case "readyToMerge":
      return "ready to merge";
    case "merged":
      return "merged";
    case "requested":
      return item.required ? "your review is required" : "your review was requested";
    case "dueSoon":
      return `review due in ${hours(item.leftMs)}`;
    case "overdue":
      return item.reminder ? "review still overdue" : "review overdue";
    case "needsMe":
      return "needs you";
    case "toReview":
      return "to review";
    case "waitingForFeedback":
      return "waiting for your feedback";
    case "waitingForReviewers":
      return "waiting for reviewers";
  }
}

const itemsOf = (s: PrSignals): Item[] => [...s.events, ...s.states.map((kind) => ({ kind }))];
const labelOf = (r: PrPollResult): string => `!${r.pr.pullRequestId} ${r.pr.title}`;

export interface AlertOptions {
  /** The PR's repository is the open one (Checkout on requested and dueSoon). */
  inOpenRepo?: (repo: PrPollResult["pr"]["repository"]) => boolean;
}

/** The notifications (from the notified events) and the badge lines (from the card's) of one poll. */
export function pollAlerts(
  results: readonly PrPollResult[],
  alerts: Readonly<Record<string, unknown>> | undefined,
  options: AlertOptions = {},
): PollAlerts {
  const notifications: AlertNotification[] = [];
  const badge: BadgeLine[] = [];
  for (const r of results) {
    const label = labelOf(r);
    for (const e of routePr<PrEvent>(r.notified.events, alerts).notification) {
      notifications.push({
        kind: e.kind,
        prKey: r.key,
        text: `${label}: ${phraseOf(e)}`,
        ...("sourceCommit" in e && e.sourceCommit ? { sourceCommit: e.sourceCommit } : {}),
        ...((e.kind === "dueSoon" || e.kind === "requested") &&
        options.inOpenRepo?.(r.pr.repository)
          ? { inOpenRepo: true }
          : {}),
      });
    }
    const lines = routePr<Item & { kind: Kind }>(itemsOf(r.card), alerts).badge.map(phraseOf);
    if (lines.length > 0) badge.push({ prKey: r.key, line: `${label}: ${lines.join(", ")}` });
  }
  return { notifications, badge };
}

/** The picker rows of the digest, when `alerts` routes `digest` to a notification (FR-008). */
export function digestItems(
  digest: DigestEvent,
  results: readonly PrPollResult[],
  alerts: Readonly<Record<string, unknown>> | undefined,
): { label: string; prKey: string }[] {
  if (routePr([digest], alerts).notification.length === 0) return [];
  return digest.keys.flatMap((key) => {
    const r = results.find((x) => x.key === key);
    return r ? [{ label: labelOf(r), prKey: key }] : [];
  });
}
