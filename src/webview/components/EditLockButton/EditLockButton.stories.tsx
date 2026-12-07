import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { EditLockButton } from "./EditLockButton.tsx";

const meta = {
  title: "Controls/EditLockButton",
  component: EditLockButton,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row" },
  },
} satisfies Meta<typeof EditLockButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Locked: Story = { args: { locked: true } };
export const Editing: Story = { args: { locked: false, minutesLeft: 9 } };
