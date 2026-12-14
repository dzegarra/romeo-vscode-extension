import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { ActivityBar } from "./ActivityBar.tsx";

const meta = {
  title: "Layout/ActivityBar",
  component: ActivityBar,
  decorators: [width(180)],
  args: {
    model: { activity: "Development", done: 16, inProgress: 20, notStarted: 16, hours: 84 },
  },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column" },
  },
} satisfies Meta<typeof ActivityBar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Ok: Story = {};
export const Short: Story = {
  args: { model: { activity: "Development", done: 0, inProgress: 0, notStarted: 131, hours: 120 } },
};
/** An activity nobody has hours in: red against 0h. */
export const AgainstZero: Story = {
  args: { model: { activity: "Testing", done: 0, inProgress: 0, notStarted: 12, hours: 0 } },
};
export const Empty: Story = {
  args: { model: { activity: "Design", done: 0, inProgress: 0, notStarted: 0, hours: 4 } },
};
/** No capacity data in Azure DevOps: the number is italic. */
export const NoCapacity: Story = {
  args: {
    model: {
      activity: "Development",
      done: 0,
      inProgress: 8,
      notStarted: 8,
      hours: 40,
      estimated: true,
    },
  },
};
/** Estimates: no unit after the numbers. */
export const EstimateUnits: Story = {
  args: {
    model: { activity: "Development", done: 2, inProgress: 5, notStarted: 4, hours: 14, unit: "" },
  },
};
export const Narrow: Story = {
  decorators: [width(72)],
  args: {
    model: {
      activity: "Development",
      done: 0,
      inProgress: 0,
      notStarted: 20,
      hours: 40,
      hideNumbers: true,
    },
  },
};
/** Over with every category: done, in progress and not started share the bar; only the number is red. */
export const OverMixed: Story = {
  args: {
    model: { activity: "Development", done: 20, inProgress: 40, notStarted: 90, hours: 120 },
  },
};
