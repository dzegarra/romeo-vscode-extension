import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Progress } from "./Progress.tsx";

const meta = {
  title: "Primitives/Progress",
  component: Progress,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", padding: 16, width: 260 },
  },
} satisfies Meta<typeof Progress>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { done: 2, inProgress: 3, total: 7 } };
export const NotStarted: Story = {
  args: { done: 0, inProgress: 0, total: 4 },
  parameters: { boardsUI: { hide: true } },
};
export const AllDone: Story = {
  args: { done: 4, inProgress: 0, total: 4 },
  parameters: { boardsUI: { hide: true } },
};
/** A wider scope on the same scale: the faint layer, with the front share solid at the start of each segment. */
export const WithScope: Story = {
  args: { done: 1, inProgress: 4, total: 40, scope: { done: 12, inProgress: 14 } },
};
