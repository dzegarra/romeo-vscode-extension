import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Badge } from "./Badge.tsx";

const meta = {
  title: "Primitives/Badge",
  component: Badge,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row" },
  },
} satisfies Meta<typeof Badge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const DaysLeft: Story = { args: { tone: "accent", children: "5 days left" } };
export const Ended: Story = { args: { icon: "calendar", children: "Ended 13 Nov" } };
export const Starts: Story = {
  args: { tone: "accent", icon: "calendar", children: "Starts 23 Nov" },
};
export const Outline: Story = { args: { tone: "outline", children: "Shared by 2 teams" } };
export const Hint: Story = { args: { ghost: true, children: "No team" } };
export const Count: Story = { args: { tone: "count", size: "sm", children: "3" } };
export const CountSolid: Story = {
  args: { tone: "count", size: "sm", solid: true, children: "2" },
};
export const Info: Story = { args: { tone: "info", children: "Review" } };
export const Success: Story = { args: { tone: "success", children: "Ready" } };
export const Warning: Story = { args: { tone: "warning", size: "sm", children: "zZ 3d" } };
export const Danger: Story = { args: { tone: "danger", icon: "x", children: "CI failed" } };
export const Color: Story = {
  args: { tone: "color", color: "var(--team-3)", children: "Platform" },
};
export const Snoozed: Story = {
  args: { tone: "outline", size: "sm", icon: "bell-off", children: "2 snoozed" },
};
