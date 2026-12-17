import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { SnoozedChip } from "./SnoozedChip.tsx";

const meta = {
  title: "Markers/SnoozedChip",
  component: SnoozedChip,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row" },
  },
} satisfies Meta<typeof SnoozedChip>;
export default meta;
type Story = StoryObj<typeof meta>;

export const OneAlert: Story = {
  args: {
    noun: "team rule alerts",
    snoozed: [{ message: "Is Active but has no tasks", until: "until 15:30" }],
  },
};
export const SeveralWarnings: Story = {
  args: {
    noun: "team rule warnings",
    snoozed: [
      { message: "Add 1 more required reviewer (team rule: at least 2)", until: "until 15:30" },
      { message: "No changelog change (CHANGELOG.md)", until: "until Thu 18 Dec" },
    ],
  },
};
