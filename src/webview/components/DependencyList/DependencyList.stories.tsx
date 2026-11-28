import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { DependencyList } from "./DependencyList.tsx";

const meta = {
  title: "Details/DependencyList",
  component: DependencyList,
  decorators: [width(320)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof DependencyList>;
export default meta;
type Story = StoryObj<typeof meta>;

const pred = {
  id: 28,
  type: { name: "Product Backlog Item", color: "#0098C7", icon: "icon_list" },
  title: "Store cards securely",
  state: "New",
  sprint: "Sprint 4",
  risk: false,
  category: "Proposed",
  stateColor: "#b2b2b2",
} as const;
const succ = {
  id: 31,
  type: { name: "Task", color: "#A4880A", icon: "icon_clipboard" },
  title: "Saved cards in the mobile app",
  state: "New",
  risk: false,
  category: "Proposed",
  stateColor: "#b2b2b2",
} as const;

/** The predecessor ends after this item starts (risk); the successor has no sprint. */
export const PredecessorWithRisk: Story = {
  args: { predecessors: [{ ...pred, risk: true }], successors: [succ] },
};
export const WithoutSprint: Story = {
  args: { predecessors: [], successors: [succ] },
};
export const NoRisk: Story = { args: { predecessors: [pred], successors: [] } };
/** The model has the state name only: no ring. */
export const WithoutStateRing: Story = {
  args: {
    predecessors: [{ id: 28, title: "Store cards securely", state: "New", risk: true }],
    successors: [],
  },
};
export const Empty: Story = { args: { predecessors: [], successors: [] } };
