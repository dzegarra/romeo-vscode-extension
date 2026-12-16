import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { SidebarTabs, type SidebarTab } from "./SidebarTabs.tsx";

const tabs = (now?: number, work?: number, prs?: number): SidebarTab[] => [
  {
    id: "now",
    label: "Now",
    ...(now === undefined ? {} : { count: now }),
    highlight: (now ?? 0) > 0,
    accessibleLabel: now ? `Now, ${now} need you` : "Now",
  },
  {
    id: "work",
    label: "Work",
    ...(work === undefined ? {} : { count: work }),
    highlight: false,
    accessibleLabel: work === undefined ? "Work" : `Work, ${work} items`,
  },
  {
    id: "prs",
    label: "PRs",
    ...(prs ? { count: prs > 9 ? "9+" : prs } : {}),
    highlight: !!prs,
    accessibleLabel: prs ? `PRs, ${prs} ${prs === 1 ? "needs" : "need"} you` : "PRs",
  },
];

const meta = {
  title: "Layout/SidebarTabs",
  component: SidebarTabs,
  decorators: [width(300)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 12, padding: 8 },
  },
} satisfies Meta<typeof SidebarTabs>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NowSelected: Story = {
  args: { tabs: tabs(3, 7, 2), selected: "now" },
};
export const WorkSelected: Story = {
  args: { tabs: tabs(3, 7, 2), selected: "work" },
};
export const PrsSelected: Story = {
  args: { tabs: tabs(3, 7, 2), selected: "prs" },
};
export const NothingNeedsYou: Story = {
  args: { tabs: tabs(0, 7, 1), selected: "now" },
};
export const UnknownCounts: Story = {
  args: { tabs: tabs(undefined, 7), selected: "work" },
};
export const WorkOnly: Story = {
  args: { tabs: tabs(undefined, 7).slice(1, 2), selected: "work" },
};
export const Narrow: Story = {
  decorators: [width(260)],
  args: { tabs: tabs(12, 148, 12), selected: "now" },
};

export const PrsCountZero: Story = {
  args: { tabs: tabs(3, 7, 0), selected: "now" },
};
export const PrsCountOne: Story = {
  args: { tabs: tabs(3, 7, 1), selected: "now" },
};
export const PrsCountCapped: Story = {
  args: { tabs: tabs(3, 7, 12), selected: "now" },
};
export const PrsCountSelected: Story = {
  args: { tabs: tabs(3, 7, 1), selected: "prs" },
};
