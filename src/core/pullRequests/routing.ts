import type { EventKind, StateKind } from "./events";

// Where each kind of event goes (052 FR-009): a notification, the badges, both, or neither. Pure.
// `none` still draws the note on the card: routing only decides notifications and badges.

export type Route = "both" | "notification" | "badge" | "none";
export type Kind = EventKind | StateKind;

const EVENT_KINDS: readonly EventKind[] = [
  "newComments",
  "openCount",
  "reopened",
  "vote",
  "reviewers",
  "readyToMerge",
  "merged",
  "replied",
  "resolved",
  "newCommits",
  "requested",
  "dueSoon",
  "overdue",
  "digest",
];
const STATE_KINDS: readonly StateKind[] = [
  "needsMe",
  "toReview",
  "waitingForFeedback",
  "waitingForReviewers",
];

/** The routes: states only badge or none, merged and digest only notification or none. */
const ALLOWED: Record<string, readonly Route[]> = {
  state: ["badge", "none"],
  merged: ["notification", "none"],
  digest: ["notification", "none"],
};
const ALL: readonly Route[] = ["both", "notification", "badge", "none"];

export const DEFAULT_ROUTES: Readonly<Record<Kind, Route>> = {
  newComments: "badge",
  openCount: "badge",
  reopened: "badge",
  vote: "badge",
  reviewers: "badge",
  replied: "badge",
  resolved: "badge",
  newCommits: "badge",
  waitingForFeedback: "badge",
  needsMe: "badge",
  toReview: "badge",
  // Waiting for reviewers is never notified nor counted (FR-003).
  waitingForReviewers: "none",
  requested: "both",
  dueSoon: "both",
  overdue: "both",
  readyToMerge: "both",
  merged: "notification",
  digest: "notification",
};

const isState = (kind: Kind): kind is StateKind =>
  (STATE_KINDS as readonly string[]).includes(kind);
const allowed = (kind: Kind): readonly Route[] => ALLOWED[isState(kind) ? "state" : kind] ?? ALL;

/** The route of a kind from the `alerts` setting; unknown, missing or not allowed for the kind: its default. */
export function routeOf(kind: Kind, alerts: Readonly<Record<string, unknown>> | undefined): Route {
  const set = alerts?.[kind];
  return typeof set === "string" && (allowed(kind) as readonly string[]).includes(set)
    ? (set as Route)
    : DEFAULT_ROUTES[kind];
}

export const ROUTED_KINDS: readonly Kind[] = [...EVENT_KINDS, ...STATE_KINDS];

export interface Routed<T extends { kind: Kind }> {
  /** Events for the notifier. */
  notification: T[];
  /** Events and states that count in the badges. */
  badge: T[];
}

/** One PR's items split into its notification and badge lists. */
export function routePr<T extends { kind: Kind }>(
  items: readonly T[],
  alerts: Readonly<Record<string, unknown>> | undefined,
): Routed<T> {
  const notification: T[] = [];
  const badge: T[] = [];
  for (const item of items) {
    const route = routeOf(item.kind, alerts);
    if (route === "both" || route === "notification") notification.push(item);
    if (route === "both" || route === "badge") badge.push(item);
  }
  return { notification, badge };
}
