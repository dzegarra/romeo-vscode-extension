import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { RefreshButton } from "./RefreshButton.tsx";

const meta = {
  title: "Controls/RefreshButton",
  component: RefreshButton,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", gap: 12, padding: 8 },
  },
} satisfies Meta<typeof RefreshButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = { args: {} };
export const Busy: Story = { args: { busy: true } };
/** Same args as Busy: check it with `prefers-reduced-motion: reduce` emulated (nothing turns). */
export const BusyReducedMotion: Story = { args: Busy.args };
