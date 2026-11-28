import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { SprintStrip, type StripDay } from "./SprintStrip.tsx";

const days = (past: number, left: number): StripDay[] => [
  ...Array<StripDay>(past).fill("past"),
  "today",
  ...Array<StripDay>(left).fill("left"),
];

const meta = {
  title: "Rows/SprintStrip",
  component: SprintStrip,
  decorators: [width(300)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 12, padding: 8 },
  },
} satisfies Meta<typeof SprintStrip>;
export default meta;
type Story = StoryObj<typeof meta>;

const base = {
  name: "Iteration 2",
  teams: ["My Agile Project Team"],
  otherDates: 0,
  tooltip: ["My Agile Project Team · Iteration 2 · 9–20 Nov"],
};

export const MidSprint: Story = {
  args: {
    ...base,
    days: days(5, 4),
    daysLeft: 5,
    lastDay: false,
    urgent: false,
  },
};
export const TwoDaysLeft: Story = {
  args: {
    ...base,
    days: days(8, 1),
    daysLeft: 2,
    lastDay: false,
    urgent: true,
  },
};
export const LastDay: Story = {
  args: { ...base, days: days(9, 0), daysLeft: 1, lastDay: true, urgent: true },
};
export const Ended: Story = {
  args: {
    ...base,
    name: "Sprint 2",
    teams: ["My Scrum project Team"],
    days: Array<StripDay>(10).fill("past"),
    daysLeft: 0,
    lastDay: false,
    urgent: false,
    ended: { nextStart: "16 Nov" },
  },
};
export const TeamsOnOtherDates: Story = {
  args: {
    ...base,
    name: "Sprint 2",
    teams: ["My Scrum project Team"],
    days: days(3, 6),
    daysLeft: 7,
    lastDay: false,
    urgent: false,
    otherDates: 1,
    tooltip: ["My Scrum project Team · Sprint 2 · 2–13 Nov", "Team B · B Sprint 1 · 9–27 Nov"],
  },
};
export const LongTeamList: Story = {
  args: {
    ...base,
    teams: ["My Agile Project Team", "Team C", "Platform and Tooling", "Mobile Checkout"],
    days: days(5, 4),
    daysLeft: 5,
    lastDay: false,
    urgent: false,
  },
};
export const Skeleton: Story = {
  args: {
    ...base,
    days: [],
    daysLeft: 0,
    lastDay: false,
    urgent: false,
    skeleton: true,
  },
};
export const Narrow: Story = {
  decorators: [width(260)],
  args: {
    ...base,
    days: days(5, 4),
    daysLeft: 5,
    lastDay: false,
    urgent: false,
    otherDates: 2,
  },
};
