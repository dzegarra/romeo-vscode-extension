import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, inTree } from "../storyFrames.tsx";
import { CleanRow } from "./CleanRow.tsx";

const meta = {
  title: "Rows/CleanRow",
  component: CleanRow,
  decorators: [inTree],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof CleanRow>;
export default meta;
type Story = StoryObj<typeof meta>;

export const OneBranch: Story = { args: { count: 1 } };
export const SeveralBranches: Story = { args: { count: 4 } };
export const Focused: Story = { args: { count: 4, focused: true } };
