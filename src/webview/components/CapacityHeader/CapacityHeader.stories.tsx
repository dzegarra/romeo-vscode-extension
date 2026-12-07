import type { Meta, StoryObj } from "@storybook/react-vite";
import { T } from "../../../../design/data.ts";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { CapacityHeader } from "./CapacityHeader.tsx";

const meta = {
  title: "Layout/CapacityHeader",
  component: CapacityHeader,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ width: 740 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof CapacityHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ByTeamTaskHours: Story = {
  args: { grouping: "team", modeLabel: "Task hours" },
};
export const ByTeamWithoutSkill: Story = {
  args: {
    grouping: "team",
    modeLabel: `${T.Pbi.name} estimates`,
    withoutSkill: 4,
    unmatchedRules: 1,
  },
};
export const ByPersonUnassigned: Story = {
  args: { grouping: "person", modeLabel: `${T.Pbi.name} estimates`, unassigned: 5 },
};
export const NoVelocity: Story = {
  args: {
    grouping: "team",
    modeLabel: `${T.Pbi.name} estimates`,
    noVelocity: ["Team B"],
  },
};
export const Off: Story = { args: { grouping: "team" } };

/** The plan is locked: "Edit plan". */
export const Locked: Story = {
  args: { grouping: "team", modeLabel: "Task hours", lock: { locked: true } },
};
/** Editing (assign and estimate write): the amber button with the minutes left. */
export const Editing: Story = {
  args: { grouping: "team", modeLabel: "Task hours", lock: { locked: false, minutesLeft: 9 } },
};
