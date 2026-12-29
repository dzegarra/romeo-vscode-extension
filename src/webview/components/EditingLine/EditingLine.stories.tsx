import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { EditingLine } from "./EditingLine.tsx";

const meta = {
  title: "Rows/EditingLine",
  component: EditingLine,
  parameters: { docs: { description: { component: componentDocs(readme) } } },
} satisfies Meta<typeof EditingLine>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Editing: Story = { args: { minutes: 4 } };
export const LastMinute: Story = { args: { minutes: 1 } };
