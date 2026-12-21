import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Button } from "../Button/Button.tsx";
import { Hint } from "./Hint.tsx";

const meta = {
  title: "Primitives/Hint",
  component: Hint,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row" },
  },
} satisfies Meta<typeof Hint>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    text: "Product Backlog Item 24 · Committed · in progress",
    open: true,
    children: <Button variant="secondary">Committed</Button>,
  },
  decorators: [
    (Story) => (
      <div style={{ paddingBottom: 48 }}>
        <Story />
      </div>
    ),
  ],
};
