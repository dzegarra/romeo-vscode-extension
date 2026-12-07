import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { EstimateCard } from "./EstimateCard.tsx";

const meta = {
  title: "Layout/EstimateCard",
  component: EstimateCard,
  decorators: [width(300)],
  args: { label: "Story Points", value: 3 },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column" },
  },
} satisfies Meta<typeof EstimateCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Editing: Story = {};
/** No estimate yet: Enter on a number sets it. */
export const Empty: Story = { args: { value: undefined } };
/** Not a number: the input turns red and Enter does nothing. */
export const Invalid: Story = { args: { draft: "abc" } };
/** The write is on its way: the input is locked. */
export const Writing: Story = { args: { writing: true } };
/** The input is cleared on an estimate that is set: Enter removes it. */
export const Removing: Story = { args: { draft: "" } };
