import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { SprintGroupHeader } from "./SprintGroupHeader.tsx";

const meta = {
  title: "Rows/SprintGroupHeader",
  component: SprintGroupHeader,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 12, padding: 8 },
  },
} satisfies Meta<typeof SprintGroupHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Current: Story = {
  args: {
    title: "Iteration 2",
    badge: "5 days left",
    badgeTone: "accent",
    subtitle: "9–20 Nov · My Agile Project Team, Team C",
    done: 2,
    inProgress: 2,
    total: 4,
  },
};
export const EndedFolded: Story = {
  args: {
    title: "Sprint 2",
    badge: "Ended 13 Nov",
    subtitle: "2–13 Nov · next starts 16 Nov · My Scrum project Team",
    done: 1,
    inProgress: 2,
    total: 6,
    collapsed: true,
  },
};
export const OtherItems: Story = {
  args: {
    title: "Other items",
    variant: "other",
    subtitle: "On no backlog of your teams",
    total: 3,
  },
};
