import type { Meta, StoryObj } from "@storybook/react-vite";
import { CoverageBadge } from "./CoverageBadge.tsx";

const meta = {
  title: "Primitives/CoverageBadge",
  component: CoverageBadge,
  parameters: { boardsUI: { layout: "row" } },
} satisfies Meta<typeof CoverageBadge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Low: Story = { args: { percent: 42.6, tip: "42% of the lines covered" } };
export const Fair: Story = { args: { percent: 65.6, tip: "65% of the lines covered" } };
export const Good: Story = { args: { percent: 87, tip: "87% of the lines covered" } };
export const Excellent: Story = { args: { percent: 97.2, tip: "97% of the lines covered" } };
export const Labelled: Story = { args: { percent: 87, labelled: true, strong: true } };
/** Not known: a dash in the muted colour. */
export const Unknown: Story = { args: {} };
