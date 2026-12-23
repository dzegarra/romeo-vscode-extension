import type { Meta, StoryObj } from "@storybook/react-vite";
import type { CSSProperties } from "react";
import { rowSprintsFor } from "../../../core/board/sprintRows.ts";
import { nowPosition } from "../../../core/board/timeScale.ts";
import readme from "./README.md?raw";
import { day, FROM, NO_WEEKENDS, rowsOf, scaleOf, TODAY } from "../BoardAxis/boardFixture.ts";
import { componentDocs } from "../storyFrames.tsx";
import { BoardGrid, type BoardGridProps } from "./BoardGrid.tsx";

const rows = rowsOf();
const HEIGHT = 240;
const ROW_H = 72;
const bandsOf = (until = rows): BoardGridProps["rowsBands"] =>
  ["Team A", "Team B", "Team C"].map((team, i) => ({
    top: i * (ROW_H + 8),
    height: ROW_H,
    sprints: rowSprintsFor(until, team),
  }));

const meta = {
  title: "Board/BoardGrid",
  component: BoardGrid,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 8 },
  },
  // A panel is 700 px wide (its minimum); the grid fills the days area of the board.
  decorators: [
    (Story) => (
      <div
        className="relative w-175 overflow-x-auto border border-hairline bg-[var(--page,var(--bg))]"
        style={{ height: HEIGHT }}
      >
        <div style={{ position: "relative", height: HEIGHT } as CSSProperties}>
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    scale: scaleOf(80 / 7),
    height: HEIGHT,
    rowsBands: bandsOf(),
    today: TODAY,
  },
} satisfies Meta<typeof BoardGrid>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Week precision: a line per week, and each row's own sprint starts, projected hatching and gaps. */
export const Default: Story = {};

/** Month precision: a line per month. */
export const MonthPrecision: Story = {
  args: { scale: scaleOf(30 / 7, FROM, day("2027-05-02")) },
};

/** Day precision: a faint line per day, a stronger one per week, today's column, weekends and a person's days off. */
export const DayPrecision: Story = {
  args: {
    scale: scaleOf(48, day("2026-11-23"), day("2026-12-20")),
    now: nowPosition(new Date(2026, 11, 2, 10, 30)),
    bands: [
      { from: day("2026-11-28"), to: day("2026-11-30") },
      { from: day("2026-12-05"), to: day("2026-12-07") },
      { from: day("2026-12-12"), to: day("2026-12-14") },
    ],
    personDaysOff: [
      {
        top: 0,
        height: ROW_H,
        from: day("2026-12-08"),
        to: day("2026-12-10"),
        title: "Ana is off",
      },
    ],
  },
};

/** The band down the current sprint of each row (an option; the Sprint timeline leaves it off). */
export const CurrentSprint: Story = { args: { currentSprint: true } };

/** Projected sprints hatched and a gap with "No sprint", in the rows that have them only. */
export const ProjectedAndGap: Story = {
  args: {
    scale: scaleOf(80 / 7, day("2026-12-14"), day("2027-03-14")),
    rowsBands: bandsOf(rowsOf(TODAY, day("2027-03-14"))),
  },
};

/** A row with no sprints gets the time lines only. */
export const RowWithoutSprints: Story = {
  args: { rowsBands: [{ top: 0, height: ROW_H }, ...(bandsOf()?.slice(1) ?? [])] },
};

/** No sprints: every row gets the time lines only. */
export const NoSprints: Story = {
  args: { rowsBands: [0, 1, 2].map((i) => ({ top: i * (ROW_H + 8), height: ROW_H })) },
};

/** Weekends hidden (`hideDay` from `hiddenNonWorking`): the lines follow the visible days. */
export const HiddenWeekends: Story = {
  args: {
    scale: scaleOf(48, day("2026-11-23"), day("2026-12-20"), NO_WEEKENDS),
    rowsBands: bandsOf(),
  },
};

/** Only what is inside the render window is drawn. */
export const Windowed: Story = { args: { window: [200, 500] } };
