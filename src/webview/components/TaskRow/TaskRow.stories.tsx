import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { SCRUM_24 } from "../../../../design/data.ts";
import { TaskRow } from "./TaskRow.tsx";

const [done, inProgress, toDo] = SCRUM_24.tasks!;

const meta = {
  title: "Rows/TaskRow",
  component: TaskRow,
  decorators: [
    (Story) => (
      <ul style={{ listStyle: "none", margin: 0, padding: 4, background: "var(--sunken)" }}>
        <Story />
      </ul>
    ),
  ],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof TaskRow>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Done: Story = { args: done! };
export const InProgressFocused: Story = { args: { ...inProgress!, focused: true } };
export const ToDoUnassigned: Story = { args: toDo! };
