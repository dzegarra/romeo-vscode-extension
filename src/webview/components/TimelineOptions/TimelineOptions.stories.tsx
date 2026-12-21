import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, onPopover } from "../storyFrames.tsx";
import { TimelineOptions } from "./TimelineOptions.tsx";

const meta = {
  title: "Controls/TimelineOptions",
  component: TimelineOptions,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  decorators: [onPopover("options")],
} satisfies Meta<typeof TimelineOptions>;
export default meta;
type Story = StoryObj<typeof meta>;

export const AllOff: Story = {
  args: {
    value: {
      groupCompleted: false,
      eventsAlwaysVisible: false,
      showWeekends: false,
    },
  },
};
export const Mixed: Story = {
  args: {
    value: {
      groupCompleted: true,
      eventsAlwaysVisible: false,
      showWeekends: false,
    },
  },
};

export const ReviewsOn: Story = {
  args: {
    value: {
      showReviews: true,
      groupCompleted: true,
      eventsAlwaysVisible: false,
      showWeekends: false,
    },
  },
};
export const ReviewsOff: Story = {
  args: {
    value: {
      showReviews: false,
      groupCompleted: true,
      eventsAlwaysVisible: false,
      showWeekends: false,
    },
  },
};
