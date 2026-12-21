import type { Meta, StoryObj } from "@storybook/react-vite";
import { Skeleton } from "./Skeleton.tsx";
import readme from "./README.md?raw";

const meta = {
  title: "Primitives/Skeleton",
  component: Skeleton,
  parameters: { docs: { description: { component: readme } } },
} satisfies Meta<typeof Skeleton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Line: Story = { args: { width: "60%", height: "var(--space-2)" } };
export const Circle: Story = {
  args: { shape: "circle", width: "var(--avatar-md)", height: "var(--avatar-md)" },
};
