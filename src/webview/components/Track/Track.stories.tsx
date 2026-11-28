import type { Meta, StoryObj } from "@storybook/react-vite";
import { trackOf } from "../../../../design/data.ts";
import readme from "./README.md?raw";
import { componentDocs, inList, width } from "../storyFrames.tsx";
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

const wide = { density: "wide" } as const;
const wideAt = [width(900)];

export const WideNothingYet: Story = {
  args: {
    track: make({ branch: "yourMove" }, "Branch · no branch yet"),
    ...wide,
  },
  decorators: wideAt,
};
export const WideDraft: Story = {
  args: {
    track: make({
      branch: ["passed", "feature/24-example"],
      pullRequest: ["inFlight", "draft"],
    }),
    ...wide,
  },
  decorators: wideAt,
};
export const WideCiRunning: Story = {
  args: { ...CiRunning.args!, ...wide },
  decorators: wideAt,
};
export const WideCiFailed: Story = {
  args: {
    track: make({
      branch: "passed",
      pullRequest: ["passed", "!57, published 24 Nov"],
      ci: ["yourMove", "failed: 2 tests"],
      review: ["inFlight", "1 of 2, waiting for User 3"],
    }),
    ...wide,
  },
  decorators: wideAt,
};
export const WideReview: Story = {
  args: { ...CiPassed.args!, ...wide },
  decorators: wideAt,
};
export const WideReadyToMerge: Story = {
  args: { ...ReadyToMerge.args!, ...wide },
  decorators: wideAt,
};
export const WideAllPassed: Story = {
  args: { ...AllPassed.args!, ...wide },
  decorators: wideAt,
};
