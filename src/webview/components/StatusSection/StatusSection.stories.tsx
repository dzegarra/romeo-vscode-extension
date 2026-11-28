import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { inTree } from "../storyFrames.tsx";
import { StatusSection } from "./StatusSection.tsx";

const meta = {
  title: "Rows/StatusSection",
  component: StatusSection,
  decorators: [inTree],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof StatusSection>;
export default meta;
type Story = StoryObj<typeof meta>;

export const InProgress: Story = { args: { category: "InProgress", count: 2 } };
export const NotStarted: Story = { args: { category: "Proposed", count: 3 } };
export const Resolved: Story = { args: { category: "Resolved", count: 1 } };
export const UnknownCategory: Story = {
  args: { category: "Unknown", count: 1 },
};
