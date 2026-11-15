import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { SCRUM } from "../../../../design/data.ts";
import { inTree } from "../storyFrames.tsx";
import { StatusSection } from "../StatusSection/StatusSection.tsx";
import { WorkItemCard } from "../WorkItemCard/WorkItemCard.tsx";
import { SprintGroup } from "./SprintGroup.tsx";

const meta = {
  title: "Rows/SprintGroup",
  component: SprintGroup,
  decorators: [inTree],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof SprintGroup>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  args: {
    title: "Sprint 3",
    badge: "Starts 16 Nov",
    subtitle: "16–27 Nov · My Scrum project Team",
  },
};
export const WithItems: Story = {
  args: {
    title: "B Sprint 1",
    badge: "5 days left",
    badgeTone: "accent",
    subtitle: "9–20 Nov · Team B",
    total: 2,
  },
  render: (args) => (
    <SprintGroup {...args}>
      <StatusSection category="Proposed" count={1}>
        <WorkItemCard {...SCRUM.groups[1]!.cards[0]!} />
      </StatusSection>
    </SprintGroup>
  ),
};
