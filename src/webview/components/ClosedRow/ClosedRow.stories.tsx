import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { SCRUM } from "../../../../design/data.ts";
import { inTree } from "../storyFrames.tsx";
import { cardProps } from "../WorkItemCard/storyCards.ts";
import { WorkItemCard } from "../WorkItemCard/WorkItemCard.tsx";
import { ClosedRow } from "./ClosedRow.tsx";

const meta = {
  title: "Rows/ClosedRow",
  component: ClosedRow,
  decorators: [inTree],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof ClosedRow>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Folded: Story = { args: { count: 3 } };
export const Expanded: Story = {
  args: { count: 1, expanded: true },
  render: (args) => (
    <ClosedRow {...args}>
      <WorkItemCard {...cardProps(SCRUM.groups[0]!.closed[0]!)} />
    </ClosedRow>
  ),
};
