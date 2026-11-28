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

const AGILE: FilterGroup[] = [
  {
    id: "type",
    title: "Type",
    values: [
      {
        value: "User Story",
        label: "User Story",
        hidden: false,
        color: "#0098C7",
      },
      { value: "Bug", label: "Bug", hidden: false, color: "#CC293D" },
    ],
  },
  {
    id: "category",
    title: "State",
    values: [
      { value: "InProgress", label: "In progress", hidden: false },
      { value: "Proposed", label: "Not started", hidden: false },
      { value: "Resolved", label: "Resolved", hidden: false },
      { value: "Completed", label: "Completed", hidden: false },
    ],
  },
];
const hide = (groups: FilterGroup[], values: string[]): FilterGroup[] =>
  groups.map((g) => ({
    ...g,
    values: g.values.map((v) => ({ ...v, hidden: values.includes(v.value) })),
  }));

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
  args: { open: false, groups: AGILE, hiddenInUse: 0 },
};
export const ClosedWithBadge: Story = {
  args: { open: false, groups: hide(AGILE, ["Proposed"]), hiddenInUse: 1 },
};
export const Open: Story = {
  args: { open: true, groups: AGILE, hiddenInUse: 0 },
};
export const ValuesHidden: Story = {
  args: {
    open: true,
    groups: hide(AGILE, ["Bug", "Completed"]),
    hiddenInUse: 2,
  },
};
/** Basic has no Resolved or Removed category: no chip for them (FR-020). */
export const BasicProcess: Story = {
  args: {
    open: true,
    hiddenInUse: 0,
    groups: [
      {
        id: "type",
        title: "Type",
        values: [{ value: "Issue", label: "Issue", hidden: false, color: "#339947" }],
      },
      {
        id: "category",
        title: "State",
        values: [
          { value: "InProgress", label: "In progress", hidden: false },
          { value: "Proposed", label: "Not started", hidden: false },
          { value: "Completed", label: "Completed", hidden: false },
        ],
      },
    ],
  },
};
