import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import { LoadMeter } from "./LoadMeter.tsx";

const meta = {
  title: "Layout/LoadMeter",
  component: LoadMeter,
  decorators: [width(140)],
  args: { model: { planned: 6, capacity: 8 } },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column" },
  },
} satisfies Meta<typeof LoadMeter>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Under: Story = {};
export const Thick: Story = { args: { size: "thick" } };
export const Over: Story = { args: { model: { planned: 9.5, inProgress: 4, capacity: 8 } } };
export const Parts: Story = {
  args: { model: { planned: 5, done: 2, inProgress: 3, capacity: 10 } },
};
export const Empty: Story = { args: { model: { planned: 0, capacity: 10 } } };
/** No capacity data in Azure DevOps: the number is italic. */
export const Estimated: Story = {
  args: { model: { planned: 4, capacity: 8, estimated: true } },
};
export const DaysOff: Story = {
  args: {
    model: { planned: 4, capacity: 8, daysOff: "Days off: Thu Nov 12 – Fri Nov 13 (2 days)" },
  },
};
/** "Days off in meters" on: the scale is the whole sprint and the days off are hatched at the end. */
export const DaysOffInMeters: Story = {
  args: {
    model: {
      planned: 3,
      done: 2,
      capacity: 8,
      sprintCapacity: 10,
      daysOff: "Days off: Thu Nov 12 – Fri Nov 13 (2 days)",
    },
  },
};
export const DaysOffInMetersThick: Story = {
  args: { ...DaysOffInMeters.args, size: "thick" },
};
export const Compact: Story = {
  decorators: [width(80)],
  args: { model: { planned: 10, capacity: 8, width: 72, daysOff: "Off on Jan 2" } },
};
/** Nobody has hours: an activity bar against 0h, thick. */
export const NoRoom: Story = {
  args: { size: "thick", model: { planned: 12, capacity: 0, unit: "h", noRoom: true } },
};
/** Marked over by another rule (a person over in one activity): only the number turns red. */
export const OverFlag: Story = {
  args: { model: { planned: 6, capacity: 8, unit: "h", over: true } },
};
/** By person (051/FR-005): the count is green below the capacity. */
export const Fits: Story = { args: { model: { planned: 4, done: 2, capacity: 10, tone: "fits" } } };
/** Nothing planned against a capacity: green too. */
export const FitsEmpty: Story = { args: { model: { planned: 0, capacity: 10, tone: "fits" } } };
/** The total equals the capacity: the count is orange. */
export const Full: Story = { args: { model: { planned: 5, done: 3, capacity: 8, tone: "full" } } };
/** The total, done included, is over: red (6 open + 3 done against 8). */
export const OverOnTotal: Story = { args: { model: { planned: 6, done: 3, capacity: 8 } } };
/** No capacity, nothing planned: no colour. */
export const NoCapacityZero: Story = { args: { model: { planned: 0, capacity: 0 } } };
/** A guide, not a limit: never over, no colour. */
export const Guide: Story = { args: { model: { planned: 12, capacity: 8, neverOver: true } } };
/** A past sprint: capacity is not read; the work is the capacity. A full bar by state, never over, just the total. */
export const Past: Story = {
  args: { model: { planned: 5, done: 6, inProgress: 2, capacity: 0, past: true } },
};
export const PastThick: Story = {
  args: {
    size: "thick",
    model: { planned: 20, done: 32, inProgress: 8, capacity: 0, unit: "h", past: true },
  },
};
/** Days as the time unit (048): "d" sticks to the number, as "h" does. */
export const Days: Story = {
  args: { model: { planned: 3.5, done: 1, inProgress: 1, capacity: 5, unit: "d" } },
};
/** A named estimate unit (048): a short longer than one letter is spaced ("2.5/5 pts"). */
export const EstimateUnit: Story = {
  decorators: [width(160)],
  args: { model: { planned: 2.5, done: 1, inProgress: 1, capacity: 5, unit: "pts" } },
};
