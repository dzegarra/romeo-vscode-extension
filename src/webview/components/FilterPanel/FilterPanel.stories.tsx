import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { FilterPanel, type FilterGroup } from "./FilterPanel.tsx";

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
        label: "Unfinished predecessors",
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

const meta = {
  title: "Controls/FilterPanel",
  component: FilterPanel,
  decorators: [toolbar, width(300)],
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
/** Every group, nothing hidden. */
export const Open: Story = {
  args: { open: true, groups: ALL, hiddenInUse: 0 },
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
  decorators: [width(300)],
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
  decorators: [width(340)],
  args: {
    open: true,
    hiddenInUse: 1,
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
