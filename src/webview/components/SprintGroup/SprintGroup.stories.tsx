import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { SCRUM } from "../../../../design/data.ts";
import { inTree } from "../storyFrames.tsx";
import { ClosedRow } from "../ClosedRow/ClosedRow.tsx";
import { cardProps } from "../WorkItemCard/storyCards.ts";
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
      <WorkItemCard {...cardProps(SCRUM.groups[1]!.cards[0]!)} />
    </SprintGroup>
  ),
};
/** In progress first, then the rest, then the closed fold: no state sections between them. */
export const InProgressFirst: Story = {
  args: {
    title: "Sprint 2",
    badge: "Ended 13 Nov",
    subtitle: "3–13 Nov · My Scrum project Team",
    total: 5,
  },
  render: (args) => {
    const { cards, closed } = SCRUM.groups[0]!;
    return (
      <SprintGroup {...args}>
        {cards.map((c) => (
          <WorkItemCard key={c.id} {...cardProps(c)} />
        ))}
        {closed.length > 0 ? (
          <ClosedRow count={closed.length} expanded={false} onToggle={() => undefined}>
            {closed.map((c) => (
              <WorkItemCard key={c.id} {...cardProps(c)} />
            ))}
          </ClosedRow>
        ) : null}
      </SprintGroup>
    );
  },
};
