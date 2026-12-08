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
    done: 2,
    inProgress: 2,
    total: 4,
  },
};
export const EndedFolded: Story = {
  args: {
    title: "Sprint 2",
    badge: "Ended 13 Nov",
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
    total: 3,
  },
};

/** The whole sprint's bar with the user's share in front; the count is the sprint's (019 FR-014). */
export const WithSprintCounts: Story = {
  args: {
    title: "Iteration 1",
    badge: "4 days left",
    badgeTone: "accent",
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
const lane = {
  title: "Iteration 1",
  badge: "4 days left",
  badgeTone: "accent",
  dates: "16–27 Nov",
  datesFull: "Mon 16 Nov – Fri 27 Nov 2026",
  status: "running",
  done: 1,
  inProgress: 4,
  total: 8,
  sprint: { done: 12, inProgress: 14, total: 40 },
} as const;
/** At rest: the user's bar and count; the badge has a tooltip with the full dates. */
export const Rest: Story = { args: lane };
const hoverPlay =
  (sel: string): Story["play"] =>
  async ({ canvasElement }) => {
    canvasElement
      .querySelector(sel)
      ?.dispatchEvent(new PointerEvent("pointerover", { bubbles: true }));
  };
/** Pointer over the bar: the bar and count are the sprint's (play: hover). */
export const Hover: Story = { args: lane, play: hoverPlay('[role="progressbar"]') };
/** Pointer over the badge: the dates replace it (play: hover). */
export const HoverBadge: Story = { args: lane, play: hoverPlay('[class*="slot"]') };
/** The sprint's counts not read: hover keeps the user's bar. */
export const NoCounts: Story = { args: { ...lane, sprint: undefined } };
/** No dates: the badge stays on hover. */
export const NoDates: Story = {
  args: {
    ...lane,
    badge: "No dates",
    badgeTone: "neutral",
    dates: undefined,
    datesFull: undefined,
  },
};
/** Stuck under the toolbar: one line (fold button, name, count, badge). */
export const Stuck: Story = {
  args: lane,
  decorators: [
    (Story: React.ComponentType) => (
      <div data-stuck="">
        <Story />
      </div>
    ),
  ],
};
/** Hovered while stuck: the dates replace the badge on the one line. */
export const StuckHover: Story = {
  args: lane,
  decorators: Stuck.decorators!,
  play: Hover.play!,
};
/** Upcoming: neutral badge with the calendar icon. */
export const Upcoming: Story = {
  args: {
    ...lane,
    badge: "Starts 23 Nov",
    badgeTone: "neutral",
    status: "upcoming",
    dates: "23 Nov–4 Dec",
    datesFull: "Mon 23 Nov – Fri 4 Dec 2026",
  },
};
export const Ended: Story = {
  args: {
    ...lane,
    badge: "Ended 13 Nov",
    badgeTone: "neutral",
    status: "ended",
    dates: "2–13 Nov",
    datesFull: "Mon 2 Nov – Fri 13 Nov 2026",
  },
};
export const Folded: Story = { args: { ...lane, collapsed: true } };
/** Nothing of yours and no sprint counts: no bar, no count. */
export const NoCards: Story = {
  args: { ...lane, total: 0, done: 0, inProgress: 0, sprint: undefined },
};
/** The cards are loading: an empty track, no count. */
export const Loading: Story = { args: { ...lane, loading: true } };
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
