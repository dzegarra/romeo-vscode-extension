import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import {
  BRANCH_PUSHED,
  CI_EXPIRED,
  CI_FAILED_MINE,
  CI_RUNNING,
  DATED,
  DONE,
  DRAFT_PR,
  IN_REVIEW,
  MERGED_MY_MOVE,
  NO_BRANCH,
  VOTE_NEEDED,
  track,
} from "./storyTracks.ts";
import { TrackBars } from "./TrackBars.tsx";

const meta = {
  title: "Rows/TrackBars",
  component: TrackBars,
  args: { stations: CI_FAILED_MINE, label: "Track of 24", names: "short" },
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
export const ReviewOneOfTwoApproved: Story = { args: { stations: IN_REVIEW } };
/** Nothing reached yet: the line says what comes next. */
export const NextPullRequest: Story = { args: { stations: BRANCH_PUSHED } };
export const NoBranchYet: Story = { args: { stations: NO_BRANCH } };
export const DraftPr: Story = { args: { stations: DRAFT_PR } };
export const CiRunning: Story = { args: { stations: CI_RUNNING } };
/** The last run passed but expired: amber on anyone's PR, the caption "CI · expired". */
export const CiExpired: Story = { args: { stations: CI_EXPIRED } };
export const MyVoteIsNeeded: Story = { args: { stations: VOTE_NEEDED } };
export const MergedMyMove: Story = { args: { stations: MERGED_MY_MOVE } };
export const Merged: Story = { args: { stations: DONE } };
export const NotKnown: Story = {
  args: { stations: track("xxxxxx"), notKnown: "links not read" },
};
/** Full names (wider panels). */
export const FullNames: Story = { args: { names: "full" } };
export const NoNames: Story = { args: { names: "none" } };
