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

export const State: Story = {
  args: { label: "Approved", hidden: false, color: "#007acc", marker: { kind: "dot" }, count: 3 },
};
export const StateHidden: Story = {
  args: { label: "Approved", hidden: true, color: "#007acc", marker: { kind: "dot" }, count: 3 },
};
export const PullRequest: Story = {
  args: {
    label: "CI failed",
    hidden: false,
    color: "var(--danger)",
    marker: { glyph: "circle-x" },
    count: 1,
  },
};
export const NoPullRequest: Story = {
  args: { label: "No PR", hidden: false, marker: { kind: "dot", hollow: true }, count: 2 },
};
export const Priority: Story = {
  args: {
    label: "P1",
    hidden: false,
    color: "var(--danger)",
    marker: { kind: "swatch" },
    count: 2,
  },
};
export const PriorityNone: Story = {
  args: {
    label: "None",
    hidden: false,
    color: "var(--fg-subtle)",
    marker: { kind: "swatch", hollow: true },
    count: 1,
  },
};
export const Waiting: Story = {
  args: {
    label: "Predecessors open",
    hidden: false,
    color: "var(--warning)",
    marker: { kind: "dot" },
    count: 1,
  },
};
export const Duplicates: Story = {
  args: { label: "Duplicates", hidden: false, marker: { glyph: "copy" }, count: 1 },
};
export const WithoutCount: Story = {
  args: { label: "Bug", hidden: false, color: "#CC293D", marker: { kind: "swatch" } },
};
export const KeyboardFocus: Story = {
  args: { label: "Resolved", hidden: false, focused: true, marker: { kind: "dot" }, count: 1 },
};

export const ToneBug: Story = {
  args: { label: "Bug", hidden: false, color: "var(--danger)", marker: { kind: "dot" }, count: 4 },
};
export const ToneApproved: Story = {
  args: {
    label: "Approved",
    hidden: false,
    color: "var(--success)",
    marker: { kind: "dot" },
    count: 3,
  },
};
