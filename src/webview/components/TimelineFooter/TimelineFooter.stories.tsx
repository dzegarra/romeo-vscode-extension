import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { TimelineFooter } from "./TimelineFooter.tsx";

const meta = {
  title: "Rows/TimelineFooter",
  component: TimelineFooter,
  parameters: { docs: { description: { component: componentDocs(readme) } } },
} satisfies Meta<typeof TimelineFooter>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Loading: Story = {
  args: { footer: { loading: "Reading the state history of 3 work items", asleep: [] } },
};
export const Asleep: Story = {
  args: {
    footer: {
      loading: "",
      asleep: [
        { id: "i119", title: "Rework the export dialog" },
        { id: "i121", title: "Retry failed uploads" },
      ],
    },
  },
};
export const LoadingAndAsleep: Story = {
  args: {
    footer: {
      loading: "Reading the state history of 3 work items and the PR events of 2 PRs",
      asleep: [{ id: "i119", title: "Rework the export dialog" }],
    },
  },
};
