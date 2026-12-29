import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Button } from "../Button/Button.tsx";
import { Toast, type ToastMessage } from "./Toast.tsx";

const meta = {
  title: "Feedback/Toast",
  component: Toast,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column" },
  },
  // The transform holds the fixed message inside the story's frame.
  decorators: [
    (Story) => (
      <div style={{ position: "relative", height: 120, transform: "translateZ(0)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Toast>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithUndo: Story = {
  args: { toast: { id: 1, message: "Moved #123 to Sprint 7" }, onUndo: () => {}, timeout: 0 },
};

/** Move twice to see the replacement; it leaves after 8 s unless pointed at or focused. */
export const Live: Story = {
  args: { toast: null },
  render: () => {
    const [toast, setToast] = useState<ToastMessage | null>(null);
    const [moves, setMoves] = useState(0);
    return (
      <>
        <Button
          compact
          onClick={() => {
            setMoves(moves + 1);
            setToast({ id: moves, message: `Moved #123 to Sprint ${7 + moves}` });
          }}
        >
          Move
        </Button>
        <Toast toast={toast} onUndo={() => setToast(null)} onDismiss={() => setToast(null)} />
      </>
    );
  },
};
