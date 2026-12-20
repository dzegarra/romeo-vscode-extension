import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Chip } from "./Chip.tsx";

const meta = {
  title: "Controls/Chip",
  component: Chip,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", gap: 8, padding: 8 },
  },
} satisfies Meta<typeof Chip>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Toggle: Story = {
  args: { label: "Bug", count: 4, dot: true, color: "#CC293D", onClick: () => {}, pressed: true },
};
export const ToggleOff: Story = {
  args: {
    label: "Bug",
    count: 4,
    dot: true,
    off: true,
    color: "#CC293D",
    onClick: () => {},
    pressed: false,
  },
};
export const Focused: Story = { args: { ...Toggle.args, focused: true } };
export const Removable: Story = { args: { label: "Sprint 12", onRemove: () => {} } };
export const RemovableTeam: Story = {
  args: { label: "Team B", dot: true, color: "var(--team-1)", onRemove: () => {} },
};
export const RemovableDisabled: Story = {
  args: { label: "Sprint 12", onRemove: () => {}, disabled: true },
};
export const Clickable: Story = { args: { label: "Area: Web", onClick: () => {} } };
export const ClickableDisabled: Story = {
  args: { label: "Area: Web", onClick: () => {}, disabled: true },
};
