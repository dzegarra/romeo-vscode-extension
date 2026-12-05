import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { PlannerSkeleton } from "./PlannerSkeleton.tsx";

const meta = {
  title: "Layout/PlannerSkeleton",
  component: PlannerSkeleton,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ width: 1200, border: "1px solid var(--hairline)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PlannerSkeleton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Loading: Story = {};
