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

export const DaysLeft: Story = {
  args: { tone: "accent", children: "5 days left" },
};
export const Ended: Story = {
  args: { icon: "calendar", children: "Ended 13 Nov" },
};
export const Starts: Story = {
  args: { icon: "calendar", children: "Starts 23 Nov" },
};
export const Hint: Story = { args: { tone: "hint", children: "Shared by 2 teams" } };
export const Count: Story = { args: { tone: "count", children: "3" } };
export const Snoozed: Story = {
  args: { tone: "snoozed", icon: "bell-off", children: "2 snoozed" },
};
