import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { parseDay } from "../../../core/planner/dates.ts";
import type { SprintOverlap } from "../../../core/planner/cadences.ts";
import type { NestedSelection } from "../../../core/planner/release.ts";
import { componentDocs } from "../storyFrames.tsx";
import { SprintOverlapNotice } from "./SprintOverlapNotice.tsx";

const d = (iso: string) => parseDay(iso) as number;

const SAME: SprintOverlap = {
  team: "Alpha",
  kind: "same",
  kept: "Project\\Sprint 4",
  others: ["Project\\Sprint 4b"],
  from: d("2026-03-02"),
  to: d("2026-03-13"),
};
const PARTIAL: SprintOverlap = {
  team: "Alpha",
  kind: "partial",
  kept: "Project\\Sprint 5",
  others: ["Project\\Sprint 6"],
  from: d("2026-03-25"),
  to: d("2026-03-27"),
};
const INSIDE: SprintOverlap = {
  team: "Beta",
  kind: "inside",
  kept: "Project\\Sprint 7",
  others: ["Project\\Hardening"],
  from: d("2026-04-06"),
  to: d("2026-04-08"),
};
const LONG: SprintOverlap = {
  team: "Alpha",
  kind: "partial",
  kept: "Project\\Platform\\Releases\\2026\\Spring\\Sprint 5",
  others: ["Project\\Platform\\Releases\\2026\\Spring\\Sprint 6"],
  from: d("2026-03-25"),
  to: d("2026-03-27"),
};

const NEST_B: NestedSelection = {
  team: "Team B",
  outer: "Project\\R3",
  inner: "Project\\R3\\Sprint 127",
};
const NEST_C: NestedSelection = {
  team: "Team C",
  outer: "Project\\R3",
  inner: "Project\\R3\\Sprint 128",
};
const NEST_LONG: NestedSelection = {
  team: "Platform Engineering",
  outer: "example-org Project\\Release 2026.1\\Platform Engineering",
  inner:
    "example-org Project\\Release 2026.1\\Platform Engineering\\Sprint 6 - Payments and Billing",
};

const meta = {
  title: "Feedback/SprintOverlapNotice",
  component: SprintOverlapNotice,
  args: { overlaps: [SAME], folded: false, onToggle: () => {} },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 8, padding: 8 },
  },
} satisfies Meta<typeof SprintOverlapNotice>;
export default meta;
type Story = StoryObj<typeof meta>;

export const OneOverlap: Story = {};
export const Partial: Story = { args: { overlaps: [PARTIAL] } };
export const ThreeOverlapsTwoTeams: Story = { args: { overlaps: [SAME, PARTIAL, INSIDE] } };
export const LongPaths: Story = { args: { overlaps: [LONG] } };
export const Folded: Story = { args: { overlaps: [SAME, PARTIAL, INSIDE], folded: true } };

export const NestedOnly: Story = { args: { overlaps: [], nested: [NEST_B] } };
export const NestedLongPaths: Story = { args: { overlaps: [], nested: [NEST_LONG] } };
export const NestedWithOverlaps: Story = { args: { nested: [NEST_B] } };
export const NestedTwoTeams: Story = { args: { overlaps: [], nested: [NEST_B, NEST_C] } };
export const NestedFolded: Story = {
  args: { overlaps: [], nested: [NEST_B, NEST_C], nestedFolded: true },
};
export const NestedFoldedWithOverlaps: Story = {
  args: { nested: [NEST_B], nestedFolded: true, folded: true },
};
