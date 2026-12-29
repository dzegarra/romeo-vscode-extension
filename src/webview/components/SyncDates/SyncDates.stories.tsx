import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { SyncDates } from "./SyncDates.tsx";
import { LONG_ROWS, SYNC_ROWS } from "../SyncDialog/syncFixtures.stories.ts";

const meta = {
  title: "Planner/SyncDates",
  component: SyncDates,
  // The button at the right of a header, with room for the popover under it.
  decorators: [
    (Story) => (
      <div style={{ display: "flex", justifyContent: "flex-end", minHeight: 360 }}>
        <Story />
      </div>
    ),
  ],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 8, padding: 8 },
  },
} satisfies Meta<typeof SyncDates>;
export default meta;
type Story = StoryObj<typeof meta>;

const openPopover: Story["play"] = async ({ canvasElement }) => {
  canvasElement.querySelector<HTMLButtonElement>("button")?.click();
};

export const List: Story = { args: { items: SYNC_ROWS }, play: openPopover };
export const LongList: Story = { args: { items: LONG_ROWS }, play: openPopover };
export const OneItem: Story = { args: { items: SYNC_ROWS.slice(0, 1) }, play: openPopover };
export const Closed: Story = { args: { items: SYNC_ROWS } };
/** The popover opens by itself when the write starts. */
export const Writing: Story = {
  args: { items: SYNC_ROWS, progress: { done: 37, total: 180 } },
};
export const Cancelled: Story = {
  args: { items: SYNC_ROWS, stopped: { done: 37, total: 180 } },
  play: openPopover,
};
/** No dates to sync: no button. */
export const None: Story = { args: { items: [] } };
