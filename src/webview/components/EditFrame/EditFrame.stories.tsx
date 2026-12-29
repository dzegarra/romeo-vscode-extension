import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Button } from "../Button/Button.tsx";
import { CapacityFooter } from "../CapacityFooter/CapacityFooter.tsx";
import { EditingLine } from "../EditingLine/EditingLine.tsx";
import { EditFrame } from "./EditFrame.tsx";

/** A panel with its footer, as the planners use the frame. */
function Panel({ start }: { start: boolean }) {
  const [editing, setEditing] = useState(start);
  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        width: 700,
        height: 200,
        color: "var(--fg)",
      }}
    >
      <div
        style={{
          flex: 1,
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "flex-end",
          padding: "var(--space-3) var(--gutter, 20px)",
        }}
      >
        <Button variant="secondary" compact onClick={() => setEditing(!editing)}>
          {editing ? "Done" : "Edit plan"}
        </Button>
      </div>
      <CapacityFooter upToDate editing={editing} line={<EditingLine minutes={4} />} />
      <EditFrame editing={editing} />
    </div>
  );
}

const meta = {
  title: "Layout/EditFrame",
  component: EditFrame,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 0 },
  },
  render: ({ editing }) => <Panel start={editing} />,
} satisfies Meta<typeof EditFrame>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Editing: Story = { args: { editing: true } };
/** Press the button to see the transition in and out. */
export const Toggle: Story = { args: { editing: false } };
