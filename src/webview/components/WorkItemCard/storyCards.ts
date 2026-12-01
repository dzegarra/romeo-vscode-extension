// The cards of the stories of the cards and the rows that hold them (stories only: not exported from
// index.ts). Generic data of design/data.ts: a card with its model, and what the component needs.
import { AGILE, CUSTOM, S, SCRUM, SCRUM_24, type Card } from "../../../../design/data.ts";
import type { WorkItemCardModel } from "../../../core/cards/models.ts";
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
