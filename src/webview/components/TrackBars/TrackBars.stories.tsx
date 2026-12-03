import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import {
  BRANCH_PUSHED,
  CI_FAILED_MINE,
  CI_RUNNING,
  DATED,
  DONE,
  DRAFT_PR,
  IN_REVIEW,
  MERGED_MY_MOVE,
  NO_BRANCH,
  REMOVED,
  VOTE_NEEDED,
  track,
} from "./storyTracks.ts";
import { TrackBars } from "./TrackBars.tsx";

const meta = {
  title: "Rows/TrackBars",
  component: TrackBars,
  args: { stations: CI_FAILED_MINE, label: "Track of 24", names: "full" },
  decorators: [width(300)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof TrackBars>;
export default meta;
type Story = StoryObj<typeof meta>;

export const CiFailed: Story = {};
/** Hover a segment: its date follows the text in the native tooltip. */
export const WithDates: Story = { args: { stations: DATED } };
export const ReviewOneOfTwoApproved: Story = { args: { stations: IN_REVIEW, more: "+1 PR" } };
/** Nothing reached yet: the line says what comes next. */
export const NextPullRequest: Story = { args: { stations: BRANCH_PUSHED } };
export const NoBranchYet: Story = { args: { stations: NO_BRANCH } };
export const DraftPr: Story = { args: { stations: DRAFT_PR } };
export const CiRunning: Story = { args: { stations: CI_RUNNING } };
export const MyVoteIsNeeded: Story = { args: { stations: VOTE_NEEDED } };
export const MergedMyMoveDone: Story = { args: { stations: MERGED_MY_MOVE } };
export const Done: Story = { args: { stations: DONE } };
export const Removed: Story = { args: { stations: REMOVED, removed: true } };
export const NotKnown: Story = {
  args: { stations: track("xxxxxx"), notKnown: "links not read" },
};
/** The card strip: short names. */
export const ShortNames: Story = { args: { names: "short" } };
export const NoNames: Story = { args: { names: "none" } };
