import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { fn } from "storybook/test";
import { SCRUM } from "../../../design/data.ts";
import { inList, width } from "../components/storyFrames.tsx";
import { SidebarWorkItemCard } from "./SidebarCards.tsx";

const item = SCRUM.groups[0]!.cards[0]!;

const meta = {
  title: "Screens/SidebarWorkItemCard",
  component: SidebarWorkItemCard,
  args: { item, density: "normal", onOpen: fn() },
  decorators: [inList, width(300)],
} satisfies Meta<typeof SidebarWorkItemCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Normal: Story = {};
export const Compact: Story = { args: { density: "compact" } };
export const Selected: Story = { args: { selected: true } };
/** The page drives the task list (Expand all, Collapse all): a click only asks to toggle. */
export const TasksDriven: Story = {
  render: (args) => {
    const [open, setOpen] = useState(true);
    return (
      <SidebarWorkItemCard {...args} tasksOpen={open} onToggleTasks={() => setOpen((o) => !o)} />
    );
  },
};
/** A card without a model draws nothing. */
export const Empty: Story = { args: { item: { ...item, card: undefined } } };
