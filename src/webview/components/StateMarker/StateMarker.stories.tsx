import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { NEW, S } from "../../../../design/data.ts";
import { StateMarker } from "./StateMarker.tsx";

const meta = {
  title: "Markers/StateMarker",
  component: StateMarker,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 8 },
  },
} satisfies Meta<typeof StateMarker>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Proposed: Story = { args: { state: NEW } };
export const InProgress: Story = {
  args: { state: S("Committed", "InProgress", "#007acc") },
};
export const CustomState: Story = {
  args: { state: S("In Review", "InProgress", "#8a2be2") },
};
export const Resolved: Story = {
  args: { state: S("Resolved", "Resolved", "#ff9d00") },
};
export const Completed: Story = {
  args: { state: S("Done", "Completed", "#339933") },
};
export const Removed: Story = {
  args: { state: S("Removed", "Removed", "#888888") },
};
export const UnknownCategory: Story = {
  args: { state: S("Resolved", "Unknown") },
};
