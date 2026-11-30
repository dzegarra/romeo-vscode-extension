import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import {
  BRANCH_PUSHED,
  CI_FAILED_MINE,
  CI_RUNNING,
  DONE,
  DRAFT_PR,
  IN_REVIEW,
  MERGED_MY_MOVE,
  NO_BRANCH,
  REMOVED,
  VOTE_NEEDED,
  track,
} from "../TrackBars/storyTracks.ts";
import { MiniTrack } from "./MiniTrack.tsx";

const meta = {
  title: "Rows/MiniTrack",
  component: MiniTrack,
  args: { stations: IN_REVIEW },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row" },
  },
} satisfies Meta<typeof MiniTrack>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NoBranchYet: Story = { args: { stations: NO_BRANCH } };
export const BranchPushed: Story = { args: { stations: BRANCH_PUSHED } };
export const DraftPr: Story = { args: { stations: DRAFT_PR } };
export const CiRunning: Story = { args: { stations: CI_RUNNING } };
export const CiFailedOnMyPr: Story = { args: { stations: CI_FAILED_MINE } };
export const InReview: Story = { args: { stations: IN_REVIEW } };
export const MyVoteIsNeeded: Story = { args: { stations: VOTE_NEEDED } };
export const MergedMyMoveDone: Story = { args: { stations: MERGED_MY_MOVE } };
export const Done: Story = { args: { stations: DONE } };
export const Removed: Story = { args: { stations: REMOVED, removed: true } };
export const NotKnown: Story = { args: { stations: track("xxxxxx"), notKnown: true } };
/** Every state side by side. */
export const EveryState: Story = {
  render: () => (
    <>
      {[
        NO_BRANCH,
        BRANCH_PUSHED,
        DRAFT_PR,
        CI_RUNNING,
        CI_FAILED_MINE,
        IN_REVIEW,
        VOTE_NEEDED,
        MERGED_MY_MOVE,
        DONE,
      ].map((stations, i) => (
        <MiniTrack key={i} stations={stations} />
      ))}
      <MiniTrack stations={REMOVED} removed />
    </>
  ),
};
