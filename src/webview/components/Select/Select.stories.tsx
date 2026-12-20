import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Select } from "./Select.tsx";

const options = [
  { value: "1", label: "Sprint 3" },
  { value: "2", label: "Sprint 4" },
  { value: "3", label: "Sprint 5", disabled: true },
];

const meta = {
  title: "Primitives/Select",
  component: Select,
  args: { label: "Sprint", options, placeholder: "Pick a sprint" },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 8, width: 260 },
  },
} satisfies Meta<typeof Select>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Selected: Story = { args: { value: "2" } };
export const Hint: Story = { args: { hint: "Counts toward capacity." } };
export const ErrorState: Story = { args: { error: "Pick a sprint." } };
export const Disabled: Story = { args: { value: "1", disabled: true } };
export const Compact: Story = { args: { compact: true, hideLabel: true, value: "1" } };
