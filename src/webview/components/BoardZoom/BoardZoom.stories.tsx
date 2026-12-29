import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { BoardZoom } from "./BoardZoom.tsx";

const meta = {
  title: "Layout/BoardZoom",
  component: BoardZoom,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  args: { percent: 125, atMin: false, atMax: false },
} satisfies Meta<typeof BoardZoom>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Normal: Story = {};
/** 100 %: reset is disabled. */
export const Default: Story = { args: { percent: 100 } };
export const AtMin: Story = { args: { percent: 38, atMin: true } };
export const AtMax: Story = { args: { percent: 1000, atMax: true } };
export const Loading: Story = { args: { loading: true } };
