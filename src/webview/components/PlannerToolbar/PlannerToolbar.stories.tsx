import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import f from "./PlannerToolbarFrame.module.css";
import { PlannerToolbar } from "./PlannerToolbar.tsx";

const meta = {
  title: "Layout/PlannerToolbar",
  component: PlannerToolbar,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 0 },
  },
  decorators: [
    (Story) => (
      <div className={f.frame}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PlannerToolbar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { epics: "folded", density: "compact", step: 3, groupName: "Epics" },
};

export const Unfolded: Story = { args: { ...Default.args, epics: "unfolded" } };

/** Some Epics open, some folded: neither choice is on. */
export const Mixed: Story = { args: { ...Default.args, epics: "mixed" } };

export const Comfortable: Story = { args: { ...Default.args, density: "comfortable" } };

/** Scrolled away from today: "‹ Today" shows. */
export const TodayHidden: Story = { args: { ...Default.args, todayHidden: true } };

/** The widest view (30 px a week, the overview): zoom out is disabled. */
export const WidestZoom: Story = { args: { ...Default.args, step: 0 } };

/** The closest view: zoom in is disabled. */
export const ClosestZoom: Story = { args: { ...Default.args, step: 7 } };

export const Loading: Story = { args: { ...Default.args, loading: true } };
