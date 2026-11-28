import type { Meta, StoryObj } from "@storybook/react-vite";
import { buildAxis, type AxisIteration } from "../../../core/timeline/axis.ts";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import frame from "./TimelineAxisFrame.module.css";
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
function Frame({ axis, dayWidth, off }: { axis: Axis; dayWidth: number; off?: "mine" | "team" }) {
  return (
    <div style={{ overflowX: "auto" }}>
      <div className={frame.frame} style={gridVars(dayWidth, axis.days.length)}>
        <TimelineAxis axis={axis} dayWidth={dayWidth} {...(off ? { off } : {})} />
        <div className={frame.body}>
          <TimelineGrid axis={axis} dayWidth={dayWidth} />
        </div>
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

// Who is off (015 US4): the people off on given days of the current sprint.
const SPRINT_7 = build([sprint("7", "Sprint 7", "2026-11-16", "2026-11-27")]);
const you = { name: "You", you: true };
const person = (name: string) => ({ name, you: false });
const withOff = (off: Record<string, { name: string; you: boolean }[]>): Axis => ({
  ...SPRINT_7,
  days: SPRINT_7.days.map((d) => (off[d.date] ? { ...d, off: off[d.date]! } : d)),
});

/** Nobody is off: the strip keeps its 24 px, so days off arriving later push nothing. */
export const OffNobody: Story = {
  args,
  render: () => <Frame axis={SPRINT_7} dayWidth={58} off="team" />,
};

/** One, two and three people off: their avatars overlap by 4 px; the tooltip names them (the user last). */
export const OffOneToThree: Story = {
  args,
  render: () => (
    <Frame
      axis={withOff({
        "2026-11-18": [person("Iris Mendel")],
        "2026-11-19": [person("Iris Mendel"), person("Tom Reyes")],
        "2026-11-25": [person("Iris Mendel"), person("Tom Reyes"), person("Maya Okafor")],
      })}
      dayWidth={58}
      off="team"
    />
  ),
};

/** More than three: three avatars (the user's amber ring first) and "+N". */
export const OffMore: Story = {
  args,
  render: () => (
    <Frame
      axis={withOff({
        "2026-11-27": [
          you,
          person("Iris Mendel"),
          person("Maya Okafor"),
          person("Sam Ortega"),
          person("Tom Reyes"),
        ],
      })}
      dayWidth={58}
      off="team"
    />
  ),
};

/** The user alone, amber. */
export const OffYou: Story = {
  args,
  render: () => <Frame axis={withOff({ "2026-11-20": [you] })} dayWidth={58} off="team" />,
};

/** A narrow zoom: fewer avatars fit above a day, and "+N" keeps the count; below 40 px only the count. */
export const OffNarrow: Story = {
  args,
  render: () => (
    <Frame
      axis={withOff({
        "2026-11-18": [person("Iris Mendel"), person("Tom Reyes"), person("Maya Okafor")],
        "2026-11-27": [you, person("Iris Mendel"), person("Tom Reyes"), person("Maya Okafor")],
      })}
      dayWidth={34}
      off="team"
    />
  ),
};

/** Mine: "OFF" in the warning colour over the user's own day off. */
export const OffMine: Story = {
  args,
  render: () => <Frame axis={withOff({ "2026-11-27": [you] })} dayWidth={58} off="mine" />,
};

/** Today (We 25) is the user's day off: in Mine "OFF" hangs on the top edge, clear of the NOW label and the day label. */
export const OffTodayMine: Story = {
  args,
  render: () => <Frame axis={withOff({ "2026-11-25": [you] })} dayWidth={58} off="mine" />,
};

/** Today is a day off in Whole team: the avatars sit in the strip, above everything else. */
export const OffTodayTeam: Story = {
  args,
  render: () => (
    <Frame
      axis={withOff({ "2026-11-25": [you, person("Iris Mendel")] })}
      dayWidth={58}
      off="team"
    />
  ),
};
