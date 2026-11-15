import type { Meta, StoryObj } from "@storybook/react-vite";
import { trackOf } from "../../../../design/data.ts";
import readme from "./README.md?raw";
import { componentDocs, inList } from "../storyFrames.tsx";
import { Track } from "./Track.tsx";

const meta = {
  title: "Rows/Track",
  component: Track,
  decorators: [inList],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof Track>;
export default meta;
type Story = StoryObj<typeof meta>;

const make = trackOf;

const PASSED = { branch: "passed", pullRequest: "passed" } as const;

export const NothingYet: Story = {
  args: { track: make({}, "Branch · no branch yet", undefined) },
};
export const Draft: Story = {
  args: {
    track: make({ branch: "passed", pullRequest: ["inFlight", "draft"] }),
  },
};
export const CiRunning: Story = {
  args: {
    track: make({ ...PASSED, ci: ["inFlight", "running"], review: "inFlight" }),
  },
};
export const CiFailed: Story = {
  args: {
    track: make({ ...PASSED, ci: ["yourMove", "failed"], review: "inFlight" }),
  },
};
export const CiPassed: Story = {
  args: {
    track: make({
      ...PASSED,
      ci: "passed",
      review: ["inFlight", "waiting for votes"],
    }),
  },
};
export const ChangesRequested: Story = {
  args: {
    track: make({
      ...PASSED,
      ci: "passed",
      review: ["yourMove", "changes requested"],
    }),
  },
};
export const ReadyToMerge: Story = {
  args: {
    track: make({
      ...PASSED,
      ci: "passed",
      review: "passed",
      readyToMerge: ["yourMove", "ready"],
    }),
  },
};
export const AutoComplete: Story = {
  args: {
    track: make({
      ...PASSED,
      ci: "passed",
      review: "passed",
      readyToMerge: ["inFlight", "auto-complete"],
    }),
  },
};
export const FinishedYourMove: Story = {
  args: {
    track: make({
      ...PASSED,
      ci: "passed",
      review: "passed",
      readyToMerge: "passed",
      finished: "yourMove",
    }),
  },
};
export const FinishedInFlight: Story = {
  args: {
    track: make({
      ...PASSED,
      ci: "passed",
      review: "passed",
      readyToMerge: "passed",
      finished: ["inFlight", "In Review"],
    }),
  },
};
export const AllPassed: Story = {
  args: {
    track: make({
      ...PASSED,
      ci: "passed",
      review: "passed",
      readyToMerge: "passed",
      finished: "passed",
    }),
  },
};
export const Removed: Story = {
  args: { track: make({ branch: ["notReached", "removed"] }, "removed") },
};
export const MorePrs: Story = {
  args: {
    track: make({ ...PASSED, ci: ["yourMove", "failed"] }, "CI · failed · +1 PR", 1),
  },
};
export const SomeoneElsesMove: Story = {
  args: {
    track: {
      ...make({ ...PASSED, ci: ["inFlight", "failed"] }),
      caption: "CI · failed",
      stations: make({ ...PASSED, ci: ["inFlight", "failed"] }).stations.map((s) =>
        s.id === "ci" ? { ...s, text: "CI: in flight, failed, Ana's move" } : s,
      ),
    },
  },
};

export const CompactDraft: Story = {
  args: { ...Draft.args!, density: "compact" },
};
export const CompactCiFailed: Story = {
  args: { ...CiFailed.args!, density: "compact" },
};
export const CompactReview: Story = {
  args: { ...CiPassed.args!, density: "compact" },
};
export const CompactAllPassed: Story = {
  args: { ...AllPassed.args!, density: "compact" },
};
export const CompactNothingYet: Story = {
  args: { ...NothingYet.args!, density: "compact" },
};
