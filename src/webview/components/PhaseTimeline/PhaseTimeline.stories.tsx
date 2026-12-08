import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { PhaseTimeline, PhaseTimelineSkeleton } from "./PhaseTimeline.tsx";
import { PHASES, PHASES_BUSY, PHASES_SHORT } from "./phasesFixture.ts";

const meta = {
  title: "Components/PhaseTimeline",
  component: PhaseTimeline,
  decorators: [width(300)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof PhaseTimeline>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { phases: PHASES } };
export const ManyMarks: Story = { args: { phases: PHASES_BUSY } };
export const ShortSinglePhase: Story = { args: { phases: PHASES_SHORT } };
/** While the threads are read (a merged card just unfolded). */
export const Loading: Story = {
  args: { phases: PHASES },
  render: () => <PhaseTimelineSkeleton />,
};
