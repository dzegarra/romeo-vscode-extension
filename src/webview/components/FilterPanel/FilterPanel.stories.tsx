import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import readme from "./README.md?raw";
import { componentDocs, fluid } from "../storyFrames.tsx";
import { useState } from "react";
import { FilterPanel, type FilterGroup, type FilterPanelProps } from "./FilterPanel.tsx";

/** Rendered inside a wrapping toolbar row, as the Work tab does. */
const toolbar = (Story: () => React.ReactNode) => (
  <div
    style={{
      display: "flex",
      flexWrap: "wrap",
      gap: 6,
      justifyContent: "flex-end",
    }}
  >
    <Story />
  </div>
);

/** Generic process-like data: every group, with counts. */
const ALL: FilterGroup[] = [
  {
    id: "type",
    values: [
      {
        value: "Spike",
        label: "Spike",
        hidden: false,
        color: "#f2cb1d",
        icon: "icon_test_beaker",
        count: 2,
      },
      {
        value: "Issue",
        label: "Issue",
        hidden: false,
        color: "#B4009E",
        icon: "icon_traffic_cone",
        count: 4,
      },
      {
        value: "Bug",
        label: "Bug",
        hidden: false,
        color: "#CC293D",
        icon: "icon_insect",
        count: 1,
      },
    ],
  },
  {
    id: "state",
    values: [
      { value: "In Review", label: "In Review", hidden: false, color: "#8a2be2", count: 2 },
      { value: "Approved", label: "Approved", hidden: false, color: "#007acc", count: 3 },
      { value: "New", label: "New", hidden: false, color: "#b2b2b2", count: 2 },
    ],
  },
  {
    id: "prStatus",
    values: [
      {
        value: "draft",
        label: "Draft",
        hidden: false,
        color: "var(--fg-muted)",
        glyph: "git-pr-draft",
        count: 1,
      },
      {
        value: "inReview",
        label: "In review",
        hidden: false,
        color: "var(--link)",
        glyph: "git-pr",
        count: 1,
      },
      {
        value: "ciFailed",
        label: "CI failed",
        hidden: false,
        color: "var(--danger)",
        glyph: "circle-x",
        count: 1,
      },
      {
        value: "ready",
        label: "Ready to merge",
        hidden: false,
        color: "var(--success)",
        glyph: "circle-check",
        count: 1,
      },
      {
        value: "completed",
        label: "Completed",
        hidden: false,
        color: "var(--success)",
        glyph: "git-merge",
        count: 1,
      },
      { value: "none", label: "No PR", hidden: false, hollow: true, count: 2 },
    ],
  },
  {
    id: "priority",
    values: [
      { value: "1", label: "P1", hidden: false, color: "var(--danger)", count: 2 },
      { value: "2", label: "P2", hidden: false, color: "var(--warning)", count: 3 },
      { value: "3", label: "P3", hidden: false, color: "var(--fg-muted)", count: 1 },
      {
        value: "none",
        label: "None",
        hidden: false,
        color: "var(--fg-subtle)",
        hollow: true,
        count: 1,
      },
    ],
  },
  {
    id: "waiting",
    values: [
      {
        value: "open",
        label: "Predecessors open",
        hidden: false,
        color: "var(--warning)",
        count: 1,
      },
      { value: "none", label: "None open", hidden: false, color: "var(--success)", count: 5 },
    ],
  },
  {
    id: "duplicates",
    values: [
      {
        value: "duplicates",
        label: "Duplicates",
        hidden: false,
        color: "var(--fg-muted)",
        count: 1,
      },
    ],
  },
];
const hide = (groups: FilterGroup[], values: string[]): FilterGroup[] =>
  groups.map((g) => ({
    ...g,
    values: g.values.map((v) => ({ ...v, hidden: values.includes(`${g.id}:${v.value}`) })),
  }));
const only = (...ids: FilterGroup["id"][]) => ALL.filter((g) => ids.includes(g.id));

/** The page keeps the open group: a press on a line changes it, as in the Work tab. */
function Stateful(args: FilterPanelProps) {
  const [choice, setChoice] = useState(args.openGroup);
  return (
    <FilterPanel
      {...args}
      {...(choice === undefined ? {} : { openGroup: choice })}
      onOpenGroup={setChoice}
    />
  );
}

const meta = {
  title: "Controls/FilterPanel",
  component: FilterPanel,
  render: (args) => <Stateful {...args} />,
  decorators: [toolbar, fluid],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 16, padding: 8 },
  },
} satisfies Meta<typeof FilterPanel>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {
  args: { open: false, groups: ALL, hiddenInUse: 0 },
};
export const ClosedWithBadge: Story = {
  args: { open: false, groups: hide(ALL, ["state:New"]), hiddenInUse: 1 },
};
/** Every group, nothing hidden; Type is the group open first. */
export const Open: Story = {
  args: { open: true, groups: ALL, hiddenInUse: 0 },
};
/** Another group open (PR): its chips replace Type's under their own line. */
export const PrOpen: Story = {
  args: { open: true, groups: ALL, hiddenInUse: 0, openGroup: "prStatus" },
};
/** The open group was pressed again: every line is closed. */
export const NoneOpen: Story = {
  args: { open: true, groups: ALL, hiddenInUse: 0, openGroup: "none" },
};
/** A short view (300 x 400): the box is at most half of it, the groups scroll and the actions stay pinned. */
const SMALL = {
  options: {
    small: { name: "300 x 400", styles: { width: "300px", height: "400px" }, type: "mobile" },
    tiny: { name: "300 x 320", styles: { width: "300px", height: "320px" }, type: "mobile" },
  },
} as const;
const withManyTypes = (): FilterGroup[] => [
  {
    id: "type",
    values: Array.from({ length: 40 }, (_, i) => ({
      value: `Type ${i + 1}`,
      label: `Type ${i + 1}`,
      hidden: false,
      count: 1,
    })),
  },
  ...ALL.slice(1),
];
/** The panel is at most half the view, when the story's viewport is applied (it is not in a plain frame). */
const halfView: Story["play"] = async ({ canvasElement }) => {
  const box = canvasElement.querySelector<HTMLElement>('[role="group"][aria-label="Filters"]')
    ?.firstElementChild as HTMLElement | null | undefined;
  await new Promise((r) => setTimeout(r, 400));
  if (box && window.innerHeight <= 400)
    await expect(box.getBoundingClientRect().height).toBeLessThanOrEqual(
      window.innerHeight / 2 + 1,
    );
};
export const ManyValues: Story = {
  args: { open: true, hiddenInUse: 0, groups: withManyTypes() },
  parameters: { viewport: SMALL },
  globals: { viewport: { value: "small", isRotated: false } },
  play: halfView,
};
/** Under 360 px high the footer does not wrap and "N values hidden" is visually hidden (still read out). */
export const ManyValuesTiny: Story = {
  args: { open: true, hiddenInUse: 2, groups: hide(withManyTypes(), ["type:Type 3", "state:New"]) },
  parameters: { viewport: SMALL },
  globals: { viewport: { value: "tiny", isRotated: false } },
  play: halfView,
};
export const ValuesHidden: Story = {
  args: {
    open: true,
    groups: hide(ALL, ["prStatus:ciFailed", "type:Bug"]),
    hiddenInUse: 2,
  },
};
/** No priority field and no links read: no Priority, Waiting or Duplicates group (FR-013). */
export const FewGroups: Story = {
  decorators: [fluid],
  args: {
    open: true,
    groups: only("type", "state").concat(
      only("prStatus").map((g) => ({
        ...g,
        values: g.values.filter((v) => ["inReview", "none"].includes(v.value)),
      })),
    ),
    hiddenInUse: 0,
  },
};
/** A state the process no longer lists comes last under its own line, with a hollow dot. */
export const StateNotInProcess: Story = {
  decorators: [fluid],
  args: {
    open: true,
    hiddenInUse: 1,
    openGroup: "state",
    groups: [
      {
        id: "state",
        values: [
          { value: "In Review", label: "In Review", hidden: true, color: "#8a2be2", count: 2 },
          { value: "Approved", label: "Approved", hidden: false, color: "#007acc", count: 3 },
          { value: "New", label: "New", hidden: false, color: "#b2b2b2", count: 2 },
          {
            value: "Testing",
            label: "Testing",
            hidden: false,
            hollow: true,
            notInProcess: true,
            count: 1,
          },
        ],
      },
    ],
  },
};
/** Nothing to filter by: the panel is only the footer. */
export const NoGroups: Story = {
  args: { open: true, groups: [], hiddenInUse: 0 },
};
