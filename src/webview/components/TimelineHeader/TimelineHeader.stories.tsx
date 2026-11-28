import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { IterationPicker } from "../IterationPicker/IterationPicker.tsx";
import f from "./TimelineHeader.stories.module.css";
import { TimelineHeader } from "./TimelineHeader.tsx";
import { TimelineZoom } from "./TimelineZoom.tsx";

const meta = {
  title: "Layout/TimelineHeader",
  component: TimelineHeader,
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
} satisfies Meta<typeof TimelineHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

const iterations = [
  {
    id: "a7",
    name: "Sprint 7",
    team: "Web team",
    start: "2026-11-16",
    finish: "2026-11-27",
    current: true,
    chosen: true,
  },
];
const picker = <IterationPicker iterations={iterations} open={false} />;
const zoom = <TimelineZoom zoom={100} fit={50} />;

export const Normal: Story = {
  args: {
    picker,
    density: "normal",
    zoom,
    onLegend: () => {},
    onCollapseAll: () => {},
    onOptions: () => {},
  },
};

export const Compact: Story = { args: { ...Normal.args, density: "compact" } };

export const Loading: Story = { args: { ...Normal.args, loading: true } };

/** Refresh is running over a drawn timeline: the arrows turn and collapse all is disabled. */
export const Refreshing: Story = { args: { ...Normal.args, refreshing: true } };

export const CollapseAll: Story = {
  args: { ...Normal.args, onCollapseAll: () => {} },
};

/** The zoom at "fit": − is disabled (the whole axis already shows). */
export const ZoomAtFit: Story = {
  args: { ...Normal.args, zoom: <TimelineZoom zoom={50} fit={80} /> },
};

/** The zoom at its maximum: + is disabled. */
export const ZoomAtMax: Story = {
  args: { ...Normal.args, zoom: <TimelineZoom zoom={1000} fit={50} /> },
};

/** Legend and options open: their buttons are drawn pressed. */
export const PanelsOpen: Story = {
  args: { ...Normal.args, legendOpen: true, optionsOpen: true },
};
