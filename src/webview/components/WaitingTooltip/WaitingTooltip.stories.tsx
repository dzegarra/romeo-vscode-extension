import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { CONTEXT_CARD } from "../../../../design/data.ts";
import { WaitingTooltip } from "./WaitingTooltip.tsx";

const meta = {
  title: "Markers/WaitingTooltip",
  component: WaitingTooltip,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row" },
  },
} satisfies Meta<typeof WaitingTooltip>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { predecessors: CONTEXT_CARD.predecessors! },
};
