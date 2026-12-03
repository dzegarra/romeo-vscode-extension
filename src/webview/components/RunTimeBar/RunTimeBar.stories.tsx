import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { RunTimeBar } from "./RunTimeBar.tsx";

const MINUTE = 60 * 1000;

const meta = {
  title: "Components/RunTimeBar",
  component: RunTimeBar,
  args: {
    waitMs: 12 * MINUTE,
    runMs: 49 * MINUTE,
    scaleMs: 120 * MINUTE,
    tone: "green",
    label: "Waited 12m · ran 49m",
  },
  decorators: [width(280)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 12, width: 300 },
  },
} satisfies Meta<typeof RunTimeBar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Green: Story = {};
export const NoWait: Story = { args: { waitMs: 0 } };
export const Failed: Story = { args: { waitMs: 9 * MINUTE, runMs: 37 * MINUTE, tone: "red" } };
export const LongWaitCut: Story = { args: { waitMs: 134 * MINUTE, runMs: 54 * MINUTE } };
export const Going: Story = {
  args: { waitMs: 14 * MINUTE, runMs: 21 * MINUTE, restMs: 19 * MINUTE, tone: "blue", going: true },
};
export const Waiting: Story = { args: { waitMs: 6 * MINUTE, runMs: 0, tone: "blue" } };
