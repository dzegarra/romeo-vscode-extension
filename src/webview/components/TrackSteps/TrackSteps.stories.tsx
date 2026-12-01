import type { Meta, StoryObj } from "@storybook/react-vite";
import type { Track } from "../../../core/track/track.ts";
import { componentDocs, width } from "../storyFrames.tsx";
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
} from "../TrackBars/storyTracks.ts";
import readme from "./README.md?raw";
import { TrackSteps } from "./TrackSteps.tsx";
import { currentStation, type Station } from "../../../core/track/stations.ts";

const of = (stations: Station[], morePrs?: number): Track => ({
  stations,
  lookAt: (currentStation(stations) ?? stations[5]!).id,
  caption: "",
  ...(morePrs ? { morePrs } : {}),
});

const meta = {
  title: "Rows/TrackSteps",
  component: TrackSteps,
  args: { track: of(CI_FAILED_MINE) },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 720, width: "100%" }}>
        <Story />
      </div>
    ),
  ],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof TrackSteps>;
export default meta;
type Story = StoryObj<typeof meta>;

export const CiFailed: Story = {};
export const NoBranchYet: Story = { args: { track: of(NO_BRANCH) } };
export const NextPullRequest: Story = { args: { track: of(BRANCH_PUSHED) } };
export const DraftPr: Story = { args: { track: of(DRAFT_PR) } };
export const CiRunning: Story = { args: { track: of(CI_RUNNING) } };
export const ReviewOneOfTwoApproved: Story = { args: { track: of(IN_REVIEW, 1) } };
export const MyVoteIsNeeded: Story = { args: { track: of(VOTE_NEEDED) } };
export const MergedMyMoveDone: Story = { args: { track: of(MERGED_MY_MOVE) } };
export const Completed: Story = { args: { track: of(DONE) } };
export const Removed: Story = {
  args: { track: of(REMOVED.map((st) => (st.id === "done" ? { ...st, note: "removed" } : st))) },
};
export const MorePrs: Story = { args: { track: of(CI_RUNNING, 2) } };
/** A narrow panel: two columns. */
export const Narrow: Story = { args: { track: of(CI_FAILED_MINE, 1) }, decorators: [width(300)] };
