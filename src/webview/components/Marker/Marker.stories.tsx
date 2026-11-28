import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Marker } from "./Marker.tsx";

const meta = {
  title: "Markers/Marker",
  component: Marker,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 6, align: "flex-start" },
  },
} satisfies Meta<typeof Marker>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NotAssigned: Story = {
  args: { kind: "notAssigned", assignee: "User 2" },
};
export const Waiting: Story = { args: { kind: "waiting", ids: [16, 17] } };
export const HasDuplicates: Story = {
  args: { kind: "hasDuplicates", ids: [29] },
};
export const DuplicateOf: Story = { args: { kind: "duplicateOf", ids: [40] } };
export const NotOnBoard: Story = {
  args: {
    kind: "notOnBoard",
    text: "On no sprint board: Team B did not select Sprint 2",
  },
};
