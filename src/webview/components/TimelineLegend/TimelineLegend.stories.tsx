import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, onPopover } from "../storyFrames.tsx";
import { TimelineLegend } from "./TimelineLegend.tsx";

const meta = {
  title: "Layout/TimelineLegend",
  component: TimelineLegend,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  decorators: [onPopover("legend")],
} satisfies Meta<typeof TimelineLegend>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Open: Story = {
  args: {
    states: [
      { name: "Proposed", colour: "#b2b2b2", look: "proposed", notStarted: "light" },
      { name: "Approved", colour: "#b2b2b2", look: "proposed", notStarted: "strong" },
      { name: "Ready (your color)", colour: "#d13438", look: "proposed", notStarted: "custom" },
      { name: "In progress", colour: "#007acc", look: "progress" },
      {
        name: "In review: in progress after its first PR",
        colour: "#007acc",
        look: "review",
      },
      { name: "Testing", colour: "#8764b8", look: "progress" },
    ],
  },
};
