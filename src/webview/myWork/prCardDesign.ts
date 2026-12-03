import type {
  CardReviewer,
  CardTone,
  CardVote,
  PullRequestCardModel as CoreCard,
} from "../../core/cards/models.ts";
import type { Station } from "../../core/track/stations.ts";
import { STATIONS } from "../../core/track/stations.ts";
import type { PrCard } from "../../../design/data.ts";
import type { PullRequestCardProps } from "../components/PullRequestCard/PullRequestCard.tsx";

// The shared card model of a PR of the design data (stories, canvas and tests): reviewers, comments and
// the track are illustrative, in the same generic names as the rest of the design data.

const reviewer = (name: string, vote: CardVote, required: boolean): CardReviewer => {
  const you = name === "You";
  const words: Record<CardVote, string> = {
    approved: "approved",
    declined: "declined",
    none: you ? "have not voted" : "has not voted",
    rejected: "rejected",
    suggestions: "approved with suggestions",
    wait: you ? "wait for the author" : "waits for the author",
  };
  return {
    name,
    vote,
    required,
    you,
    tip: `${name} ${words[vote]} · ${required ? "required" : "optional"}`,
  };
};

/** Passed up to `n` stations, the next in flight (or yours), the rest not reached. */
export function designStations(
  passed: number,
  next: "inFlight" | "yourMove" | "broken",
): Station[] {
  return STATIONS.map((id, i) => ({
    id,
    state: i < passed ? "passed" : i === passed ? next : "notReached",
  }));
}

const toneOf = (c: PrCard): CardTone =>
  c.completed
    ? "neutral"
    : !c.mine
      ? c.vote
        ? "neutral"
        : c.required
          ? "amber"
          : "blue"
      : c.tone === "yourMove"
        ? "amber"
        : c.tone === "ready" || c.tone === "auto"
          ? "green"
          : c.isDraft
            ? "neutral"
            : "blue";

/** The shared card model of a PR of the design data: only what its fields tell, plus illustrative reviewers. */
export function designCardOf(
  c: PrCard,
  more: Partial<
    Pick<
      CoreCard,
      | "reviewers"
      | "unresolvedComments"
      | "hereKind"
      | "age"
      | "stations"
      | "repo"
      | "size"
      | "tests"
      | "coverage"
      | "failure"
      | "openedAt"
    >
  > = {},
): CoreCard {
  const review = !c.mine;
  const reviewers = review
    ? [reviewer("You", "none", c.required === true), reviewer("User 3", "approved", false)]
    : c.approvedBy
      ? c.approvedBy.map((n) => reviewer(n, "approved", n === "User 2"))
      : c.isDraft || c.completed
        ? []
        : [
            reviewer("User 2", c.tone === "yourMove" ? "wait" : "approved", true),
            reviewer("User 3", "none", false),
          ];
  return {
    key: c.key,
    ...(c.workItemIds?.[0] !== undefined ? { workItem: c.workItemIds[0] } : {}),
    tone: toneOf(c),
    ...(c.completed ? { completed: true } : {}),
    role: c.mine ? "mine" : c.vote ? "reviewed" : "review",
    id: c.id,
    title: c.title,
    draft: c.isDraft,
    merged: c.completed,
    chip: c.completed
      ? "completed"
      : c.isDraft
        ? "draft"
        : c.ciFailed
          ? "ciFailed"
          : c.tone === "ready"
            ? "ready"
            : "inReview",
    workItems: c.workItemIds ?? [],
    ...(c.age ? { age: c.age } : c.mine && !c.completed ? { age: "3 d" } : {}),
    ...(c.author ? { author: { name: c.author } } : {}),
    ...(c.required !== undefined && !c.vote ? { required: c.required } : {}),
    reviewers,
    stations: c.completed
      ? designStations(6, "inFlight")
      : c.isDraft
        ? designStations(1, "inFlight")
        : designStations(3, c.tone === "yourMove" ? "yourMove" : "inFlight"),
    ...more,
  };
}

/** What the component takes for a PR of the design data (stories): the model and the 008 reading. */
export function designPropsOf(
  c: PrCard,
  more?: Parameters<typeof designCardOf>[1],
): Pick<
  PullRequestCardProps,
  | "card"
  | "statusLabel"
  | "statusId"
  | "tone"
  | "autoComplete"
  | "ciFailed"
  | "next"
  | "updatedSinceVote"
  | "vote"
  | "linked"
> {
  return {
    card: designCardOf(c, more),
    linked: [],
    statusLabel: c.statusLabel,
    ...(c.statusId ? { statusId: c.statusId } : {}),
    tone: c.tone,
    ...(c.autoComplete ? { autoComplete: true } : {}),
    ...(c.ciFailed ? { ciFailed: true } : {}),
    ...(c.next ? { next: c.next } : {}),
    ...(c.updatedSinceVote ? { updatedSinceVote: true } : {}),
    ...(c.vote ? { vote: c.vote } : {}),
  };
}
