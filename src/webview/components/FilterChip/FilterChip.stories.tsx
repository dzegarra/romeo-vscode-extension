import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { FilterChip } from "./FilterChip.tsx";

const meta = {
  title: "Controls/FilterChip",
  component: FilterChip,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", gap: 8, padding: 8 },
  },
} satisfies Meta<typeof FilterChip>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Shown: Story = { args: { label: "In progress", hidden: false } };
export const TypeShown: Story = {
  args: { label: "User Story", hidden: false, color: "#0098C7" },
};
export const Hidden: Story = { args: { label: "Not started", hidden: true } };
export const TypeHidden: Story = {
  args: { label: "Bug", hidden: true, color: "#CC293D" },
};
export const KeyboardFocus: Story = {
  args: { label: "Resolved", hidden: false, focused: true },
};
