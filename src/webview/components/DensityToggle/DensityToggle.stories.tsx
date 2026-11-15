import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { DensityToggle } from "./DensityToggle.tsx";

const meta = {
  title: "Controls/DensityToggle",
  component: DensityToggle,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", gap: 12, padding: 8 },
  },
} satisfies Meta<typeof DensityToggle>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Normal: Story = { args: { value: "normal" } };
export const Compact: Story = { args: { value: "compact" } };
