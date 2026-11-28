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

const two = [
  { id: "i119", title: "Rework the export dialog", days: 6, ref: ref(119) },
  { id: "i121", title: "Retry failed uploads", days: 4, ref: ref(121) },
];

export const Loading: Story = {
  args: { footer: { loading: "Loading the state history of 3 work items", asleep: [] } },
};
export const Asleep: Story = { args: { footer: { loading: "", asleep: two } } };
export const NothingAsleep: Story = {
  args: { footer: { loading: "", asleep: [] }, asleepAfterDays: 5 },
};
export const CheckOff: Story = {
  args: { footer: { loading: "", asleep: [] }, asleepAfterDays: 0 },
};
export const LoadingAndAsleep: Story = {
  args: { footer: { loading: "Loading pull requests", asleep: two } },
};
/** Before the first model: the strip is drawn, empty. */
export const NoModel: Story = { args: {} };
/** Many items: the list wraps, no "+N". */
export const ManyAsleep: Story = {
  args: {
    footer: {
      loading: "Loading the state history of 3 work items",
      asleep: Array.from({ length: 24 }, (_, i) => ({
        id: `i${100 + i}`,
        title: `Item ${100 + i}`,
        days: 3 + (i % 5),
        ref: ref(100 + i),
      })),
    },
  },
};
