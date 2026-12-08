// The cards of the stories of the cards and the rows that hold them (stories only: not exported from
// index.ts). Generic data of design/data.ts: a card with its model, and what the component needs.
import { AGILE, CUSTOM, S, SCRUM, SCRUM_24, type Card } from "../../../../design/data.ts";
import type { WorkItemCardModel } from "../../../core/cards/models.ts";
import type { ItemTrack, PrTrack } from "../../../core/track/itemTrack.ts";
import { track } from "../TrackBars/storyTracks.ts";
import type { WorkItemCardProps } from "./WorkItemCard.tsx";

/** What the card draws, taken from a card of the design data; `patch` changes its model. */
export function cardProps(
  card: Card,
  patch: { [K in keyof WorkItemCardModel]?: WorkItemCardModel[K] | undefined } = {},
): Pick<WorkItemCardProps, "card" | "type" | "state" | "menuLevel"> {
  // A key patched to `undefined` is taken off the model (no assignee, no tasks...).
  const model: Record<string, unknown> = { ...card.card!, ...patch };
  for (const [key, value] of Object.entries(patch)) if (value === undefined) delete model[key];
  // The pill follows a patched state: the name and category of the model, the colour of the category.
  const state =
    patch.state !== undefined || patch.category !== undefined
      ? S(
          patch.state ?? card.state.name,
          patch.category ?? card.state.category,
          patch.category === "Removed"
            ? "#8a8a8a"
            : patch.category === "Unknown"
              ? undefined
              : card.state.color,
        )
      : card.state;
  return {
    card: model as unknown as WorkItemCardModel,
    type: card.type,
    state,
    ...(card.menuLevel ? { menuLevel: card.menuLevel } : {}),
  };
}

/** The scrum card with tasks, a blocker, tags and a parent. */
export const NORMAL = SCRUM_24;
/** Your move: CI failed on a pull request of mine. */
export const YOUR_MOVE = AGILE.groups[0]!.cards[0]!;
/** A completed item. */
export const COMPLETED = SCRUM.groups[0]!.closed[0] ?? AGILE.groups[0]!.closed[0]!;
/** A state the process no longer has. */
export const UNKNOWN_STATE = CUSTOM.groups[0]!.cards[2]!;

type Fold = WorkItemCardModel["fold"];
type FoldPr = Fold[number]["prs"][number];
/** A pull request of a fold row, by id and chip. */
export const foldPr = (id: number, chip: FoldPr["chip"]): FoldPr => ({
  id,
  repoId: "repo-1",
  chip,
  open: chip !== "completed",
  draft: chip === "draft",
  workItems: [],
});
/** A fold row of a pull request linked to no task. */
export const lonePr = (id: number, title: string, chip: FoldPr["chip"], author = "User 2") => ({
  kind: "pullRequest" as const,
  id,
  title,
  person: { name: author },
  prs: [foldPr(id, chip)],
});

/** The fold of the scrum card: a task whose PR is a draft, a task with a CI-failed PR, and a PR on the item itself. */
export const FOLD_ROWS: Fold = [
  { ...NORMAL.card!.fold[0]!, prs: [foldPr(52, "completed")] },
  { ...NORMAL.card!.fold[1]!, prs: [foldPr(57, "ciFailed")] },
  { ...NORMAL.card!.fold[2]!, prs: [foldPr(58, "draft")] },
  lonePr(61, "Show the saved cards at checkout", "inReview"),
];

/** An open PR of a story: its stations as letters (p passed, c in flight, n your move, x not reached). */
export const openPr = (
  id: number,
  letters: string,
  notes: Record<number, string> = {},
  status: PrTrack["status"] = "active",
): PrTrack => ({
  key: `repo-1:${id}`,
  id,
  title: `Pull request ${id}`,
  status,
  stations: track(letters, notes),
});

/** The item track of a story card: the open PRs drawn, the merged count, the next step, the hint. */
export function itemTrackOf(
  prs: PrTrack[],
  extra: Partial<ItemTrack> & { more?: number } = {},
): ItemTrack & { more: number } {
  return { prs, open: prs.length, merged: 0, more: 0, ...extra };
}

/** The model patch of a story card with this item track: its tone follows the next step. */
export function withItemTrack(
  itemTrack: ItemTrack & { more: number },
): Pick<WorkItemCardModel, "itemTrack" | "tone" | "yourMove"> {
  const next = itemTrack.next;
  return {
    itemTrack,
    yourMove: next?.yourMove === true,
    tone:
      next?.kind === "reopened" ? "amber" : next?.yourMove ? "amber" : next ? "blue" : "neutral",
  };
}

const CI_PR = openPr(123, "ppnxxx", { 2: "failed" });
const DRAFT = openPr(124, "pcxxxx", { 1: "draft" }, "draft");
const YOUR_FIX: ItemTrack["next"] = {
  kind: "fixCi",
  pr: 123,
  text: "Fix CI · !123",
  yourMove: true,
};

/** One open PR, CI failed on mine: Fix CI. */
export const ONE_OPEN = withItemTrack(itemTrackOf([CI_PR], { next: YOUR_FIX }));
/** Two open PRs at different stations: the most urgent action is named. */
export const TWO_OPEN = withItemTrack(itemTrackOf([CI_PR, DRAFT], { next: YOUR_FIX }));
/** Five open PRs: three drawn, "+2 more". */
export const MORE_THAN_THREE = withItemTrack(
  itemTrackOf(
    [
      openPr(123, "pppnxx", { 3: "changes requested" }),
      openPr(124, "ppcxxx", { 2: "running" }),
      openPr(125, "ppppnx", { 4: "ready" }),
    ],
    {
      open: 5,
      more: 2,
      next: { kind: "answerReview", pr: 123, text: "Answer review · !123", yourMove: true },
    },
  ),
);
/** One open PR waiting for votes, two merged: in flight. */
export const OPEN_AND_MERGED = withItemTrack(
  itemTrackOf([openPr(126, "ppcxxx", { 2: "running" })], {
    merged: 2,
    next: { kind: "inFlight", pr: 126, text: "CI · running · !126", yourMove: false },
  }),
);
/** Every PR merged and the item still in its first state: Finish. */
export const ONLY_MERGED = withItemTrack(
  itemTrackOf([], { merged: 1, next: { kind: "finish", text: "Finish", yourMove: true } }),
);
/** Moved back after its merge: the warning colour. */
export const REOPENED = withItemTrack(
  itemTrackOf([], {
    merged: 1,
    next: { kind: "reopened", text: "Reopened after merge", yourMove: false },
  }),
);
/** A started item with no PR: the branch hint. */
export const hintOf = (hint: string) => withItemTrack(itemTrackOf([], { hint }));
/** Every linked PR unread: nothing is claimed. */
export const NOT_KNOWN = withItemTrack(itemTrackOf([], { notKnown: true }));
