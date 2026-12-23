import type { Meta, StoryObj } from "@storybook/react-vite";
import { nowPosition } from "../../../core/board/timeScale.ts";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import { BoardAxis, type AxisRange } from "./BoardAxis.tsx";
import {
  day,
  FROM,
  LABEL_W,
  NO_WEEKENDS,
  rowKeyOf,
  rowsOf,
  scaleOf,
  TODAY,
} from "./boardFixture.ts";

const meta = {
  title: "Board/BoardAxis",
  component: BoardAxis,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 8 },
  },
  // A panel is 700 px wide (its minimum).
  decorators: [
    (Story) => (
      <div className="w-175 overflow-x-auto border border-hairline">
        <Story />
      </div>
    ),
  ],
  args: {
    scale: scaleOf(80 / 7),
    rows: rowsOf(),
    labelWidth: LABEL_W,
    today: TODAY,
    now: nowPosition(new Date(2026, 11, 2, 12, 0)),
    rowSlot: (row) => (
      <>
        {row.teams.map((name) => (
          <TeamBadge key={name} name={name} />
        ))}
      </>
    ),
    dateSlot: "3 teams",
  },
} satisfies Meta<typeof BoardAxis>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Week precision (11 px a day): the Monday's date, the month on the first label of each month. */
export const Default: Story = {};

/** Month precision: the short name over its end day. */
export const MonthPrecision: Story = {
  args: { scale: scaleOf(30 / 7, FROM, day("2027-05-02")), rows: rowsOf(TODAY, day("2027-05-02")) },
};

/** Day precision (40 px a day and up): "Tu 24", today's column and chip, weekends and days off. */
export const DayPrecision: Story = {
  args: {
    scale: scaleOf(48, day("2026-11-23"), day("2026-12-20")),
    rows: rowsOf(TODAY, day("2026-12-20")),
    now: nowPosition(new Date(2026, 11, 2, 10, 30)),
    ranges: [
      { kind: "band", from: day("2026-11-28"), to: day("2026-11-30"), title: "Weekend" },
      { kind: "band", from: day("2026-12-05"), to: day("2026-12-07"), title: "Weekend" },
      { kind: "band", from: day("2026-12-12"), to: day("2026-12-14"), title: "Weekend" },
      { kind: "mark", day: day("2026-12-08"), text: "OFF", title: "Team A is off" },
      { kind: "mark", day: day("2026-12-18"), text: "Release ends" },
    ] satisfies AxisRange[],
  },
};

/** A mark is a dashed tick at its day and the tooltip of the day's label (the date stays); none on today's day. */
export const MarksReplaceLabels: Story = {
  args: {
    scale: scaleOf(48, day("2026-11-23"), day("2026-12-20")),
    rows: rowsOf(TODAY, day("2026-12-20")),
    ranges: [
      { kind: "mark", day: day("2026-12-02"), text: "OFF", title: "Team A is off" },
      { kind: "mark", day: day("2026-12-08"), text: "OFF", title: "Team A is off" },
      { kind: "mark", day: day("2026-12-18"), text: "Release ends" },
    ] satisfies AxisRange[],
  },
};

/** The sprint that holds today: link name, 2 px bracket, tint, and the days left when it fits. */
export const CurrentSprint: Story = {
  args: { today: day("2026-12-03"), rows: rowsOf(day("2026-12-03")), scale: scaleOf(24) },
};

/** Projected sprints (dashed, hatched) and a gap ("No sprint"). */
export const ProjectedAndGap: Story = {
  args: {
    scale: scaleOf(80 / 7, day("2026-12-14"), day("2027-03-14")),
    rows: rowsOf(TODAY, day("2027-03-14")),
  },
};

/** A drag over a sprint: blue where the drop is allowed, red where it is refused; a gap turns red. */
export const DropHighlights: Story = {
  args: {
    scale: scaleOf(24, FROM, day("2027-01-24")),
    rows: rowsOf(TODAY, day("2027-01-24")),
    ranges: [
      {
        kind: "highlight",
        row: rowKeyOf(rowsOf(), "Team A"),
        from: day("2026-12-01"),
        to: day("2026-12-02"),
        tone: "ok",
      },
      {
        kind: "highlight",
        row: rowKeyOf(rowsOf(), "Team C"),
        from: day("2027-01-04"),
        to: day("2027-01-05"),
        tone: "no",
      },
      {
        kind: "highlight",
        row: rowKeyOf(rowsOf(), "Team C"),
        from: day("2026-11-30"),
        to: day("2026-12-01"),
        tone: "no",
      },
    ] satisfies AxisRange[],
  },
};

/** No sprints: only the date row. */
export const NoSprints: Story = { args: { rows: [] } };

/** Weekends hidden (`hideDay` from `hiddenNonWorking`): the labels and cells follow the visible days. */
export const HiddenWeekends: Story = {
  args: { scale: scaleOf(48, day("2026-11-23"), day("2026-12-20"), NO_WEEKENDS) },
};

/** A custom row under the sprint rows. */
export const CustomRow: Story = {
  args: {
    ranges: [
      {
        kind: "custom",
        key: "off",
        from: day("2026-12-07"),
        to: day("2026-12-18"),
        render: ({ width }) => (
          <span className="flex h-full items-center px-2 text-caption text-fg-muted">
            Who is off ({Math.round(width)} px)
          </span>
        ),
      },
    ] satisfies AxisRange[],
  },
};
