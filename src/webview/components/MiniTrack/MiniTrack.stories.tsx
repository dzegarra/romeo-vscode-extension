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
} from "../TrackBars/storyTracks.ts";
import { MiniTrack } from "./MiniTrack.tsx";

const meta = {
  title: "Rows/MiniTrack",
  component: MiniTrack,
  args: { stations: IN_REVIEW },
  decorators: [width(300)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof MiniTrack>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Hover a segment: its date follows the text in the native tooltip. */
export const WithDates: Story = { args: { stations: DATED } };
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
export const MoreThanOnePr: Story = { args: { stations: IN_REVIEW, more: "+1 PR" } };
export const NotKnown: Story = { args: { stations: track("xxxxxx"), notKnown: "links not read" } };
/** The strip of a compact row: bars only, the details in the tooltip. */
export const CompactBars: Story = {
  render: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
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
        <MiniTrack key={i} stations={stations} compact />
      ))}
      <MiniTrack stations={REMOVED} removed compact />
    </div>
  ),
};
