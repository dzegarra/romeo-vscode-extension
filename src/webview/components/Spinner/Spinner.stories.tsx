import type { Meta, StoryObj } from "@storybook/react-vite";
import { Spinner } from "./Spinner.tsx";
import readme from "./README.md?raw";

const meta = {
  title: "Primitives/Spinner",
  component: Spinner,
  parameters: { docs: { description: { component: readme } }, boardsUI: { layout: "row" } },
} satisfies Meta<typeof Spinner>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { label: "Loading" } };
export const Small: Story = { args: { size: 12, label: "Loading" } };
export const OnFill: Story = {
  args: { onFill: true, label: "Loading" },
  decorators: [
    (Story) => (
      <span className="inline-flex rounded-md bg-primary p-2 text-primary-foreground">
        <Story />
      </span>
    ),
  ],
};
