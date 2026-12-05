import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { SyncBar } from "./SyncBar.tsx";
import { SYNC_ROWS } from "../SyncDialog/syncFixtures.stories.ts";

const meta = {
  title: "Planner/SyncBar",
  component: SyncBar,
  decorators: [width(600)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 8, padding: 8 },
  },
} satisfies Meta<typeof SyncBar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Mismatches: Story = { args: { items: SYNC_ROWS } };
export const OneItem: Story = { args: { items: SYNC_ROWS.slice(0, 1) } };
export const ListOpen: Story = {
  args: { items: SYNC_ROWS },
  play: async ({ canvasElement }) => {
    canvasElement.querySelector<HTMLButtonElement>("button")?.click();
  },
};
export const Writing: Story = {
  args: { items: SYNC_ROWS, progress: { done: 37, total: 180 } },
};
export const WritingStart: Story = {
  args: { items: SYNC_ROWS, progress: { done: 0, total: 180 } },
};
export const Cancelled: Story = {
  args: { items: SYNC_ROWS, stopped: { done: 37, total: 180 } },
};
/** Locked, or no date field set: the page does not draw the bar; with nothing to sync the component is empty. */
export const Hidden: Story = { args: { items: [] } };
