import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { CapacityFooter } from "./CapacityFooter.tsx";

const meta = {
  title: "Layout/CapacityFooter",
  component: CapacityFooter,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 0 },
  },
  decorators: [
    (Story) => (
      <div style={{ width: 700 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof CapacityFooter>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { args: {} };
/** Nothing is loading and everything is the latest: "Up to date" at the left. */
export const UpToDate: Story = { args: { upToDate: true } };
export const Reading: Story = { args: { progress: "Reading capacity…", busy: true } };
export const Writing: Story = { args: { progress: "Writing capacity…", busy: true } };
export const WarningsAndNotes: Story = {
  args: {
    warnings: [{ text: "3 items assigned outside" }, { text: "4 without activity" }],
    notes: [{ text: "No velocity yet" }, { text: "1 activity rule matches nothing" }],
  },
};
export const WriteError: Story = {
  args: { error: "Could not write the capacity: the team is read-only.", onRetry: () => undefined },
};
export const NotSaved: Story = {
  args: { unsaved: 2, onShowUnsaved: () => undefined },
};
export const AllStates: Story = {
  args: {
    progress: "Writing capacity…",
    busy: true,
    warnings: [{ text: "3 items assigned outside" }],
    notes: [{ text: "No velocity yet" }],
    error: "Could not write the capacity.",
    onRetry: () => undefined,
    unsaved: 1,
    onShowUnsaved: () => undefined,
  },
};
