import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { T } from "../../../../design/data.ts";
import type { Footer } from "../../../core/timeline/types.ts";
import { TimelineFooter } from "./TimelineFooter.tsx";

const ref = (id: number): Footer["asleep"][number]["ref"] => ({
  kind: "item",
  id,
  type: T.UserStory,
  state: { name: "Active", category: "InProgress", color: "#007acc" },
});

const meta = {
  title: "Rows/TimelineFooter",
  component: TimelineFooter,
  parameters: { docs: { description: { component: componentDocs(readme) } } },
} satisfies Meta<typeof TimelineFooter>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Loading: Story = {
  args: {
    footer: {
      loading: "Reading the state history of 3 work items",
      asleep: [],
    },
  },
};
export const Asleep: Story = {
  args: {
    footer: {
      loading: "",
      asleep: [
        {
          id: "i119",
          title: "Rework the export dialog",
          days: 6,
          ref: ref(119),
        },
        { id: "i121", title: "Retry failed uploads", days: 4, ref: ref(121) },
      ],
    },
  },
};
export const LoadingAndAsleep: Story = {
  args: {
    footer: {
      loading: "Reading the state history of 3 work items and the PR events of 2 PRs",
      asleep: [
        {
          id: "i119",
          title: "Rework the export dialog",
          days: 6,
          ref: ref(119),
        },
      ],
    },
  },
};
