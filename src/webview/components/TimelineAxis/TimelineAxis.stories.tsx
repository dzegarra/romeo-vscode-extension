import type { Meta, StoryObj } from "@storybook/react-vite";
import { buildAxis, type AxisIteration } from "../../../core/timeline/axis.ts";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import frame from "./TimelineAxis.stories.module.css";
import { gridVars } from "./grid.ts";
import { TimelineAxis, TimelineGrid } from "./TimelineAxis.tsx";
import type { Axis } from "../../../core/timeline/types.ts";

const meta = {
  title: "Timeline/TimelineAxis",
  component: TimelineAxis,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof TimelineAxis>;
export default meta;
type Story = StoryObj<typeof meta>;

const NOW = new Date(2026, 10, 25, 10, 30);
const WEEK = [1, 2, 3, 4, 5];
const sprint = (id: string, name: string, start: string, finish: string): AxisIteration => ({
  id,
  name,
  start,
  finish,
});
const build = (iterations: AxisIteration[], showWeekends = false): Axis => {
  const axis = buildAxis({
    iterations,
    workingDays: WEEK,
    now: NOW,
    showWeekends,
  });
  if (!axis) throw new Error("story axis");
  return axis;
};

/** The axis over a body: the grid lines behind two empty rows, as the page draws them. */
function Frame({ axis, dayWidth }: { axis: Axis; dayWidth: number }) {
  return (
    <div className={frame.frame} style={gridVars(dayWidth, axis.days.length)}>
      <TimelineAxis axis={axis} dayWidth={dayWidth} />
      <div className={frame.body}>
        <TimelineGrid axis={axis} dayWidth={dayWidth} />
      </div>
    </div>
  );
}

const args = {
  axis: build([sprint("7", "Sprint 7", "2026-11-16", "2026-11-27")]),
};

/** One current sprint: current bracket, today's column, the NOW line and two days after. */
export const CurrentSprint: Story = {
  args,
  render: () => <Frame axis={args.axis} dayWidth={58} />,
};

/** Two overlapping sprints of two teams: one bracket each, stacked. */
export const OverlappingSprints: Story = {
  args,
  render: () => (
    <Frame
      axis={build([
        sprint("7", "Sprint 7 · Web team", "2026-11-16", "2026-11-27"),
        sprint("12", "Sprint 12 · API team", "2026-11-23", "2026-12-04"),
      ])}
      dayWidth={58}
    />
  ),
};

/** Two past sprints that do not touch: the days between are hatched, without text. */
export const GapDays: Story = {
  args,
  render: () => (
    <Frame
      axis={build([
        sprint("4", "Sprint 4 · Web team", "2026-10-05", "2026-10-16"),
        sprint("6", "Sprint 6 · Web team", "2026-11-02", "2026-11-13"),
      ])}
      dayWidth={32}
    />
  ),
};

/** Weekends on: days off are shaded columns. */
export const WithWeekends: Story = {
  args,
  render: () => (
    <Frame
      axis={build([sprint("7", "Sprint 7", "2026-11-16", "2026-11-27")], true)}
      dayWidth={46}
    />
  ),
};

/** No bracket (iterations without a name row): the days alone. */
export const NoBrackets: Story = {
  args,
  render: () => <Frame axis={{ ...args.axis, brackets: [] }} dayWidth={58} />,
};

/** A narrow zoom: labels only at the start of a week. */
export const Dense: Story = {
  args,
  render: () => <Frame axis={args.axis} dayWidth={26} />,
};

/** The last working day of the current sprint: "1 day left". */
export const LastDay: Story = {
  args,
  render: () => {
    const axis = buildAxis({
      iterations: [sprint("7", "Sprint 7", "2026-11-16", "2026-11-27")],
      workingDays: WEEK,
      now: new Date(2026, 10, 27, 10, 30),
    });
    if (!axis) throw new Error("story axis");
    return <Frame axis={axis} dayWidth={58} />;
  },
};
