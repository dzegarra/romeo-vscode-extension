import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { MoveDialog } from "./MoveDialog.tsx";

const meta = {
  title: "Planner/MoveDialog",
  component: MoveDialog,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ position: "relative", width: 600, height: 420, overflow: "hidden" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof MoveDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

const base = {
  title: "Move #60301 to Sprint 128?",
  dontAsk: false,
} as const;

export const WithSideEffects: Story = {
  args: {
    ...base,
    lines: [
      { label: "#60301", text: "Platform Sprint 127 → Platform Sprint 128", tone: "plain" },
      {
        label: "2 Tasks",
        text: "#68120, #68121 (To Do) move with it · #68119 (In Progress) stays in Sprint 127",
        tone: "plain",
      },
      { label: "capacity", text: "Ana Ruiz in Sprint 128: 4d → 9d of 6d, 3d over", tone: "warn" },
      { label: "order", text: "Its predecessor #60295 (Sprint 126) stays earlier", tone: "ok" },
    ],
  },
};

/** A dependency would be planned in the wrong order. */
export const Conflict: Story = {
  args: {
    ...base,
    lines: [
      { label: "#60301", text: "Platform Sprint 127 → Platform Sprint 128", tone: "plain" },
      {
        label: "order",
        text: "Its successor #60400 (Sprint 125) would be planned earlier than it",
        tone: "error",
      },
    ],
  },
};
