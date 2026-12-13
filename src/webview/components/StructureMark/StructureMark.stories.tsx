import type { Meta, StoryObj } from "@storybook/react-vite";
import type { CSSProperties } from "react";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { StructureMark } from "./StructureMark.tsx";

const meta = {
  title: "Primitives/StructureMark",
  component: StructureMark,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 16 },
  },
  decorators: [
    (Story) => (
      <div style={{ "--tc": "var(--team-0)", padding: 12 } as CSSProperties}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof StructureMark>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Follows: Story = {
  args: { kinds: ["selected"], label: "Checkout follows Sprint 22" },
};
export const Current: Story = {
  args: { kinds: ["selected", "current"], label: "Checkout follows Sprint 21 (current)" },
};
export const Backlog: Story = {
  args: { kinds: ["backlog"], label: "Release 2026.4 is Checkout's backlog iteration" },
};
export const Default: Story = {
  args: { kinds: ["default"], label: "New Checkout items go to Release 2026.4" },
};
export const OwnsWithSubAreas: Story = {
  args: { kinds: ["ownsWithChildren"], label: "Checkout owns Web and its sub-areas" },
};
export const OwnsOnly: Story = {
  args: { kinds: ["ownsOnly"], label: "Checkout owns Admin (not its sub-areas)" },
};
export const Inherited: Story = {
  args: { kinds: ["inherited"], label: "Checkout owns Storefront through Web" },
};
export const InheritedLast: Story = {
  args: { kinds: ["inherited"], end: true, label: "Checkout owns Payments through Web" },
};
export const FollowsAndBacklog: Story = {
  args: {
    kinds: ["selected", "backlog"],
    label: "Checkout follows Release 2026.4, its backlog iteration",
  },
};
export const CurrentAndDefault: Story = {
  args: {
    kinds: ["selected", "current", "default"],
    label: "Platform follows P-Sprint 9 (current), new items go here",
  },
};
export const BacklogAndDefault: Story = {
  args: {
    kinds: ["backlog", "default"],
    label: "Release 2026.4 is the backlog iteration, new items go here",
  },
};
export const AllFour: Story = {
  args: {
    kinds: ["selected", "current", "backlog", "default"],
    label: "Checkout follows Release 2026.4 (current), its backlog iteration, new items go here",
  },
};
export const OwnsWithSubAreasAndDefault: Story = {
  args: {
    kinds: ["ownsWithChildren", "default"],
    label: "Checkout owns Web and its sub-areas, new items go here",
  },
};
export const OwnedAndInherited: Story = {
  args: {
    kinds: ["ownsWithChildren", "inherited"],
    label: "Checkout owns Storefront, and through Web",
  },
};
export const InheritedAndDefault: Story = {
  args: {
    kinds: ["inherited", "default"],
    label: "Checkout owns Storefront through Web, new items go here",
  },
};
/** No team colour (the setting off): every column uses the accent. */
export const OneAccent: Story = {
  args: { kinds: ["inherited"], end: true, label: "Owned through Web" },
  decorators: [
    (Story) => (
      <div style={{ "--tc": "var(--accent)" } as CSSProperties}>
        <Story />
      </div>
    ),
  ],
};
