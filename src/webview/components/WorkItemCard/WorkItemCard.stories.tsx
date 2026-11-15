import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { CONTEXT_CARD, SCRUM, SCRUM_24, UNKNOWN_CARD } from "../../../../design/data.ts";
import { inList, inTree } from "../storyFrames.tsx";
import { WorkItemCard } from "./WorkItemCard.tsx";

const meta = {
  title: "Cards/WorkItemCard",
  component: WorkItemCard,
  decorators: [inList, inTree],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof WorkItemCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithTasks: Story = { args: SCRUM_24 };
export const ContextSelected: Story = { args: { ...CONTEXT_CARD, selected: true } };
export const Bug: Story = { args: SCRUM.groups[0]!.cards[2]! };
export const UnknownStateHovered: Story = { args: { ...UNKNOWN_CARD, hovered: true } };
export const Compact: Story = { args: { ...SCRUM_24, density: "compact" } };
export const CompactUnfolded: Story = { args: { ...SCRUM_24, density: "normal", selected: true } };
export const CompactBug: Story = {
  args: { ...SCRUM.groups[0]!.cards[2]!, density: "compact" },
};
