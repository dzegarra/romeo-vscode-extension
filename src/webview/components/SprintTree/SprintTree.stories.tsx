import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { SidebarView } from "../SidebarView/SidebarView.tsx";
import { SprintGroup } from "../SprintGroup/SprintGroup.tsx";
import { SprintTree } from "./SprintTree.tsx";

const meta = {
  title: "Layout/SprintTree",
  component: SprintTree,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof SprintTree>;
export default meta;
type Story = StoryObj<typeof meta>;

export const TwoSprintsFolded: Story = {
  render: () => (
    <SidebarView>
      <SprintTree>
        <SprintGroup
          title="Sprint 2"
          badge="Ended 13 Nov"
          subtitle="2–13 Nov · My Scrum project Team"
          done={1}
          inProgress={2}
          total={6}
          collapsed
        />
        <SprintGroup
          title="B Sprint 1"
          badge="5 days left"
          badgeTone="accent"
          subtitle="9–20 Nov · Team B"
          total={2}
          collapsed
        />
      </SprintTree>
    </SidebarView>
  ),
};
