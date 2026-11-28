import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { SprintChip } from "./SprintChip.tsx";

const meta = {
  title: "Markers/SprintChip",
  component: SprintChip,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", gap: 12, padding: 8 },
  },
} satisfies Meta<typeof SprintChip>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Current: Story = {
  args: { name: "Sprint 12", start: "2026-11-23", finish: "2026-12-04", status: "current" },
};
export const Finished: Story = {
  args: { name: "Sprint 11", start: "2026-11-09", finish: "2026-11-20", status: "finished" },
};
export const Future: Story = {
  args: { name: "Sprint 13", start: "2026-12-07", finish: "2026-12-18", status: "future" },
};
export const NoDates: Story = { args: { name: "Sprint 14", status: "nodates" } };
/** No number: the first 3 letters. */
export const NoNumber: Story = { args: { name: "Hardening", status: "nodates" } };
export const Release: Story = {
  args: { name: "Release 2.1 S4", start: "2026-11-23", finish: "2026-12-04", status: "current" },
};
