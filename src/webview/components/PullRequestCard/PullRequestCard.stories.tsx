import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { COMPLETED_PR, SCRUM_PRS } from "../../../../design/data.ts";
import { componentDocs, inList, inTree } from "../storyFrames.tsx";
import { PullRequestCard } from "./PullRequestCard.tsx";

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

// ---- Mine (008)
export const Draft: Story = { args: draft! };
export const Waiting: Story = { args: waiting! };
export const CiRunning: Story = { args: ciRunning! };
export const ChangesRequested: Story = { args: changes! };
export const Conflicts: Story = {
  args: {
    ...changes!,
    id: 56,
    title: "Store the card token per user",
    statusLabel: "Conflicts",
  },
};
export const CiFailed: Story = { args: ciFailed! };
export const Ready: Story = { args: ready! };
export const AutoComplete: Story = { args: auto! };
export const Completed: Story = { args: COMPLETED_PR };

// ---- Reviews (009)
export const ReviewRequiredOverdue: Story = { args: required! };
export const ReviewOptional: Story = { args: optional! };
export const ReviewToday: Story = {
  args: { ...optional!, waitedDays: 0, overdue: false },
};
export const ReviewHovered: Story = { args: { ...required!, hovered: true } };
export const Selected: Story = { args: { ...ciFailed!, selected: true } };

// ---- Scenario 4 and the history (009)
export const ReviewUpdatedSinceVote: Story = {
  args: { ...required!, waitedDays: 3, updatedSinceVote: true },
};
const reviewed = {
  ...optional!,
  required: undefined,
  waitedDays: undefined,
  overdue: undefined,
};
export const ReviewedApproved: Story = {
  args: { ...reviewed, vote: { label: "You approved", kind: "approve" } },
};
export const ReviewedWaiting: Story = {
  args: {
    ...reviewed,
    vote: { label: "You are waiting for the author", kind: "wait" },
  },
};
export const ReviewedRejectedCompleted: Story = {
  args: {
    ...reviewed,
    statusLabel: "Completed",
    tone: "done",
    completed: true,
    vote: { label: "You rejected it", kind: "reject" },
  },
};

// ---- Compact (010 FR-013)
export const CompactMine: Story = {
  args: { ...ciFailed!, density: "compact" },
};
export const CompactReview: Story = {
  args: { ...required!, density: "compact" },
};
export const CompactUpdatedSinceVote: Story = {
  args: { ...required!, updatedSinceVote: true, density: "compact" },
};
export const CompactReviewed: Story = {
  args: {
    ...reviewed,
    vote: { label: "You approved", kind: "approve" },
    density: "compact",
  },
};
export const CompactCompleted: Story = {
  args: { ...COMPLETED_PR, density: "compact" },
};
