import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { SyncDialog } from "./SyncDialog.tsx";
import { LONG_ROWS, SYNC_ROWS } from "./syncFixtures.stories.ts";

const meta = {
  title: "Planner/SyncDialog",
  component: SyncDialog,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ position: "relative", width: 600, height: 620, overflow: "hidden" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SyncDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const List: Story = { args: { items: SYNC_ROWS } };
export const LongList: Story = { args: { items: LONG_ROWS } };
/** The host planned again on confirm and the list is not the one the person saw. */
export const ChangedSince: Story = { args: { items: SYNC_ROWS.slice(0, 2), changed: true } };
