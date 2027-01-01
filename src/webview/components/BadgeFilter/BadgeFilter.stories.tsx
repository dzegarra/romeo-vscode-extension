import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import type { FindBadge } from "../../../core/find/query.ts";
import { BadgeFilter, type BadgeFilterProps } from "./BadgeFilter.tsx";

/** Holds the ticks, so a story can be ticked. */
function Filter(props: BadgeFilterProps) {
  const [ticked, setTicked] = useState(props.ticked);
  const toggle = (badge: FindBadge) =>
    setTicked((old) => (old.includes(badge) ? old.filter((b) => b !== badge) : [...old, badge]));
  return <BadgeFilter {...props} ticked={ticked} onToggle={toggle} />;
}

const meta = {
  title: "Controls/BadgeFilter",
  component: BadgeFilter,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ minHeight: 220, width: 312 }}>
        <Story />
      </div>
    ),
  ],
  args: {
    rows: [
      { badge: "late", count: 4 },
      { badge: "sprint", count: 2 },
      { badge: "same", count: 7 },
      { badge: "noSprint", count: 12 },
    ],
    ticked: [],
    onToggle: () => undefined,
  },
  render: (args) => <Filter {...args} />,
} satisfies Meta<typeof BadgeFilter>;
export default meta;
type Story = StoryObj<typeof meta>;

const light = { globals: { theme: "light" } };

export const Closed: Story = {};
export const Open: Story = { args: { defaultOpen: true } };
export const OpenLight: Story = { args: Open.args!, ...light };
export const OneTicked: Story = { args: { ticked: ["late"], defaultOpen: true } };
export const SeveralOneAtZero: Story = {
  args: {
    rows: [
      { badge: "late", count: 4 },
      { badge: "sprint", count: 0 },
      { badge: "same", count: 7 },
      { badge: "noSprint", count: 12 },
    ],
    ticked: ["late", "sprint", "noSprint"],
    defaultOpen: true,
  },
};
export const SeveralOneAtZeroLight: Story = { args: SeveralOneAtZero.args!, ...light };
export const OnlyNoSprint: Story = { args: { ticked: ["noSprint"], defaultOpen: true } };
/** The Capacity planner passes no "No sprint" row. */
export const CapacityPlanner: Story = {
  args: {
    rows: [
      { badge: "late", count: 1 },
      { badge: "same", count: 3 },
    ],
    ticked: ["same"],
    defaultOpen: true,
  },
};
export const NoBadges: Story = { args: { rows: [], defaultOpen: true } };
export const Disabled: Story = { args: { disabled: true } };
