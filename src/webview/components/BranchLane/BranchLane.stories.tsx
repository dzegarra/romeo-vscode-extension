import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { gridVars } from "../TimelineAxis/grid.ts";
import { BranchLane } from "./BranchLane.tsx";

/* Fits the timeline's 600 px minimum: 180 px label + 12 days x 34 px = 588 px. */
const DAY_WIDTH = 34;

const meta = {
  title: "Rows/BranchLane",
  component: BranchLane,
  args: { dayCount: 12 },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 0, padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ ...gridVars(DAY_WIDTH, 12), ["--label-width" as string]: "180px" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof BranchLane>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Green: Story = {
  args: {
    lane: {
      id: "r1|main",
      label: "Pipelines on main",
      spans: [{ start: 1, end: 12, red: false, tip: "green · Mo 2 – Fr 13" }],
      merges: [
        { at: 2.5, pr: 14001, tip: "PR 14001 merged · Tu 3" },
        { at: 6.2, pr: 14007, tip: "PR 14007 merged · Mo 9" },
      ],
      culprits: [],
    },
  },
};

/** The branch broke after PR 14002 and is still red: the tag says since when. */
export const RedSpanWithMerge: Story = {
  args: {
    lane: {
      id: "r1|main",
      label: "Pipelines on main",
      spans: [
        { start: 1, end: 5, red: false, tip: "green · Mo 2 – Th 5" },
        { start: 5, end: 8.5, red: true, tip: "red · Th 5 – Tu 10" },
        { start: 8.5, end: 10, red: false, tip: "green · Tu 10 – We 11" },
        { start: 10, end: 11, red: true, tip: "red · We 11 – Th 12" },
      ],
      merges: [
        { at: 4.8, pr: 14002, tip: "PR 14002 merged · Th 5" },
        { at: 9.7, pr: 14011, tip: "PR 14011 merged · We 11" },
      ],
      culprits: [
        { at: 5, text: "PR 14002 → red" },
        { at: 10, text: "PR 14011 +1 → red" },
      ],
      tag: { text: "broken 3 h · after PR 14011", at: 11 },
    },
  },
};

export const SeveralRepositories: Story = {
  args: {
    lane: {
      id: "r2|release/2.0",
      label: "Pipelines on web: release/2.0",
      spans: [{ start: 3, end: 12, red: false, tip: "green · Th 5 – Fr 13" }],
      merges: [],
      culprits: [],
    },
  },
};

export const NoRuns: Story = {
  args: {
    lane: {
      id: "r1|main",
      label: "Pipelines on main",
      spans: [],
      merges: [],
      culprits: [],
      note: "No finished run on this branch yet",
    },
  },
};

/** A label longer than the pinned column: it truncates and the tooltip has it all. */
export const LongLabel: Story = {
  args: {
    lane: {
      id: "r3|release/very-long-branch-name",
      label: "Pipelines on platform-billing-service: release/2026.12-hotfix-payments",
      spans: [{ start: 1, end: 9, red: false, tip: "green · Mo 2 – We 11" }],
      merges: [],
      culprits: [],
    },
  },
};

/** The tag has no room before the lane's end: it goes under the span, ending at it. */
export const TagNearLaneEnd: Story = {
  args: {
    lane: {
      id: "r1|main",
      label: "Pipelines on main",
      spans: [
        { start: 1, end: 10.5, red: false, tip: "green · Mo 2 – Th 12" },
        { start: 10.5, end: 11.8, red: true, tip: "red · Th 12 – Fr 13" },
      ],
      merges: [{ at: 10.3, pr: 14011, tip: "PR 14011 merged · Th 12" }],
      culprits: [{ at: 10.5, text: "PR 14011 → red" }],
      tag: { text: "broken 3 h · after PR 14011", at: 11.8 },
    },
  },
};
