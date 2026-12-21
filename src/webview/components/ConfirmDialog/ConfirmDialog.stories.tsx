import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { ConfirmDialog } from "./ConfirmDialog.tsx";

const meta = {
  title: "Planner/ConfirmDialog",
  component: ConfirmDialog,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
} satisfies Meta<typeof ConfirmDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const DiscardEdits: Story = {
  args: {
    title: "Discard unsaved changes?",
    text: "Your edits to hours, days off and team members are dropped. Nothing was saved to Azure DevOps.",
    confirmLabel: "Discard edits",
  },
};
