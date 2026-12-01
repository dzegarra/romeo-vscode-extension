import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { COMPLETED_PR, SCRUM_PRS } from "../../../../design/data.ts";
import type { CardReviewer, CardVote } from "../../../core/cards/models.ts";
import { designCardOf, designPropsOf, designStations } from "../../myWork/prCardDesign.ts";
import { componentDocs, inList, inTree, width } from "../storyFrames.tsx";
import { cardProps, NORMAL } from "../WorkItemCard/storyCards.ts";
import { PullRequestCard, type PullRequestCardProps } from "./PullRequestCard.tsx";

const meta = {
  title: "Cards/PullRequestCard",
  component: PullRequestCard,
  decorators: [inList, inTree],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof PullRequestCard>;
export default meta;
type Story = StoryObj<typeof meta>;

const [changes, ciFailed, ciRunning, waiting, ready, auto, draft] = SCRUM_PRS.mine as [
  ...typeof SCRUM_PRS.mine,
];
const [required, optional] = SCRUM_PRS.reviews as [...typeof SCRUM_PRS.reviews];

/** The work item the pull requests link to (24), as the page finds it among its cards. */
const item = cardProps(NORMAL);
const linked: NonNullable<PullRequestCardProps["linked"]> = {
  id: 24,
  title: NORMAL.title,
  type: item.type,
  state: item.state,
  team: { name: "Checkout", initials: "CHE", colour: 2 },
};
const withLink = (p: ReturnType<typeof designPropsOf>) => ({ ...p, linked });

const props = (c: typeof required, more?: Parameters<typeof designCardOf>[1]) =>
  withLink(designPropsOf(c!, more));

// ---- Reviews (009): your role, then every reviewer's ring, and the open comments
export const ReviewRequired: Story = {
  args: props(required, { unresolvedComments: 3 }),
};
export const ReviewOptional: Story = { args: props(optional) };
export const ReviewHovered: Story = { args: { ...props(required), hovered: true } };
export const ReviewUpdatedSinceVote: Story = {
  args: { ...props({ ...required!, updatedSinceVote: true }), updatedSinceVote: true },
};
const reviewed = { ...optional!, required: undefined, waitedDays: undefined, overdue: undefined };
export const ReviewedApproved: Story = {
  args: props({ ...reviewed, vote: { label: "You approved", kind: "approve" } }),
};
export const ReviewedWaiting: Story = {
  args: props({ ...reviewed, vote: { label: "You are waiting for the author", kind: "wait" } }),
};

// ---- Mine (008): the age, the reviewers, the status and what holds it
export const MineCiFailed: Story = {
  args: props({ ...ciFailed!, ciFailed: true }, { hereKind: "current", unresolvedComments: 1 }),
};
export const MineChangesRequested: Story = {
  args: props(changes, { unresolvedComments: 2 }),
};
export const MineWaiting: Story = { args: props(waiting) };
export const MineCiRunning: Story = { args: props(ciRunning) };
export const MineReady: Story = { args: props(ready) };
export const MineAutoComplete: Story = { args: props({ ...auto!, autoComplete: true }) };
/** A draft nobody reviews yet: "no reviewers yet". */
export const MineDraftNoReviewers: Story = { args: props(draft) };
export const Merged: Story = { args: props(COMPLETED_PR) };
/** The card of a worktree branch, and one with no work item card on the page (draws only what is known). */
export const HereWorktree: Story = {
  args: props(waiting, { hereKind: "worktree" }),
};
export const NoLinkedWorkItem: Story = { args: designPropsOf(waiting!) };
export const Selected: Story = { args: { ...props(ciFailed), selected: true } };

// ---- Widths and density (010 FR-013)
/** 260 px: the head wraps, the rings stay at the right. */
export const Narrow260: Story = {
  args: props(required, { unresolvedComments: 3 }),
  decorators: [width(260)],
};
export const CompactReview: Story = { args: { ...props(required), density: "compact" } };
export const CompactMine: Story = {
  args: {
    ...props({ ...ciFailed!, ciFailed: true }, { unresolvedComments: 1 }),
    density: "compact",
  },
};
export const CompactDraft: Story = { args: { ...props(draft), density: "compact" } };
export const CompactMerged: Story = { args: { ...props(COMPLETED_PR), density: "compact" } };

// ---- The vote rings: colour is the vote, solid required, dashed optional
const VARIANTS: [CardVote, boolean, string][] = [
  ["approved", true, "User 2"],
  ["approved", false, "User 3"],
  ["rejected", true, "User 4"],
  ["wait", false, "User 5"],
  ["none", true, "User 6"],
  ["none", false, "User 7"],
  ["suggestions", false, "User 8"],
];
const WORDS: Record<CardVote, string> = {
  approved: "approved",
  declined: "declined",
  none: "has not voted",
  rejected: "rejected",
  suggestions: "approved with suggestions",
  wait: "waits for the author",
};
const rows = (list: typeof VARIANTS): CardReviewer[] =>
  list.map(([vote, isRequired, name]) => ({
    name,
    vote,
    required: isRequired,
    you: false,
    tip: `${name} ${WORDS[vote]} · ${isRequired ? "required" : "optional"}`,
  }));
const ringBase = props(waiting, { reviewers: rows(VARIANTS) });
/** Every vote, required (solid) then optional (dashed). */
export const VoteRings: Story = { args: ringBase };
/** The ring of a reviewer on hover: 3 px, growing into its offset; nothing around it moves. */
export const RingHover: Story = { args: { ...ringBase, ringHover: 2 } };
export const RingHoverOptional: Story = { args: { ...ringBase, ringHover: 3 } };
/** Keyboard focus on a ring does the same as hover (the ring takes focus in the play). */
export const RingFocus: Story = {
  args: ringBase,
  play: ({ canvasElement }) => {
    canvasElement.querySelectorAll<HTMLElement>("[data-reviewer]")[2]?.focus();
  },
};
export const OneOfEach: Story = {
  args: props(required, { reviewers: rows([VARIANTS[0]!, VARIANTS[3]!]) }),
};
export const StationsAllPassed: Story = {
  args: props(ready, { stations: designStations(6, "inFlight") }),
};
