import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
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
export const Editing: Story = { args: { locked: false } };
/** Press it to see the crossfade (059 FR-017). */
export const Toggle: Story = {
  args: { locked: true },
  render: (args) => {
    const [locked, setLocked] = useState(args.locked);
    return <EditLockButton locked={locked} onLock={setLocked} />;
  },
};
