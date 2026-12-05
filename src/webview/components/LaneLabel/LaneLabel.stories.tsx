import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { Avatar } from "../Avatar/Avatar.tsx";
import { LaneLabel } from "./LaneLabel.tsx";

const meta = {
  title: "Layout/LaneLabel",
  component: LaneLabel,
  decorators: [width(300)],
  args: { name: "Team Alpha" },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column" },
  },
} satisfies Meta<typeof LaneLabel>;
export default meta;
type Story = StoryObj<typeof meta>;

const stats = {
  counts: [
    { value: "317", label: "Items" },
    { value: "55", label: "Bugs", alert: true },
  ],
  days: "1,056",
  tip: "Everything of the release in this lane",
};

export const Name: Story = {};
export const Folded: Story = { args: { onToggle: () => undefined, folded: true } };
export const Unfolded: Story = { args: { onToggle: () => undefined, sub: "3 sprints" } };
export const Person: Story = {
  args: {
    name: "User 2",
    lead: <Avatar name="User 2" size="sm" card={false} />,
    sub: "Frontend",
    teams: ["Team Alpha", "Team Beta"],
  },
};
export const WithStats: Story = { args: { sub: "Sprints 14 to 19", stats } };
export const WithProgress: Story = {
  args: { stats, progress: { pct: 53, tip: "53% of the days are Done" } },
};
export const WithLines: Story = {
  args: {
    lines: [
      { text: "Sprint 17 starts in 3 days" },
      { text: "2 items outside the release", alert: true },
    ],
    action: { text: "Show more", onClick: () => undefined },
  },
};
export const LongName: Story = {
  args: { name: "The platform and payments team of the second region", onToggle: () => undefined },
};
