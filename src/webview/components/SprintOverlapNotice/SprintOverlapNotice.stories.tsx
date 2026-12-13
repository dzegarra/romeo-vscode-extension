import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { parseDay } from "../../../core/planner/dates.ts";
import type { SprintOverlap } from "../../../core/planner/cadences.ts";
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
