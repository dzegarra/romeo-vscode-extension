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

/** The whole sprint's bar with the user's share in front; the count is the sprint's (019 FR-014). */
export const WithSprintCounts: Story = {
  args: {
    title: "Iteration 1",
    badge: "4 days left",
    badgeTone: "accent",
    subtitle: "16–27 Nov · Team A",
    done: 1,
    inProgress: 4,
    total: 8,
    sprint: { done: 12, inProgress: 14, total: 40 },
  },
};
/** Counts not read or refused: the user's bar alone. */
export const WithoutSprintCounts: Story = {
  args: { ...WithSprintCounts.args, sprint: undefined },
};
/** Nothing of yours in the sprint, the sprint has work: the faint layer alone. */
export const SprintOnly: Story = {
  args: { ...WithSprintCounts.args, done: 0, inProgress: 0, total: 0 },
};
const tipFrame = [
  (Story: React.ComponentType) => (
    <div style={{ paddingBottom: 130 }}>
      <Story />
    </div>
  ),
];
/** The tooltip, drawn open: Yours alone (2/2/1 of 5). */
export const TooltipOpenYours: Story = {
  args: {
    ...WithSprintCounts.args,
    done: 2,
    inProgress: 2,
    total: 5,
    sprint: undefined,
    tooltipOpen: true,
  },
  decorators: tipFrame,
};
/** The tooltip, drawn open: Yours (2/2/1 of 5) and Sprint (2/2/3 of 7). */
export const TooltipOpen: Story = {
  args: {
    ...WithSprintCounts.args,
    done: 2,
    inProgress: 2,
    total: 5,
    sprint: { done: 2, inProgress: 2, total: 7 },
    tooltipOpen: true,
  },
  decorators: tipFrame,
};
