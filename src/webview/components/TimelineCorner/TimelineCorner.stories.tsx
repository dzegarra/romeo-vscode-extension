import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import f from "./TimelineCornerFrame.module.css";
import { TimelineCorner } from "./TimelineCorner.tsx";

const meta = {
  title: "Layout/TimelineCorner",
  component: TimelineCorner,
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
  args: { canFold: true, canUnfold: true, canToday: true },
} satisfies Meta<typeof TimelineCorner>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Normal: Story = {};
/** Nothing is open: Fold is disabled. */
export const NothingToFold: Story = { args: { canFold: false } };
/** Every row is open: Unfold is disabled. */
export const NothingToUnfold: Story = { args: { canUnfold: false } };
/** Today is outside the days drawn. */
export const TodayOutside: Story = { args: { canToday: false } };
export const Loading: Story = { args: { loading: true } };
