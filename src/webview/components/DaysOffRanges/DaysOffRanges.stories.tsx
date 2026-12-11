import type { Meta, StoryObj } from "@storybook/react-vite";
import { dayX } from "../../../core/planner/geometry.ts";
import { parseDay, type Day } from "../../../core/planner/dates.ts";
import { checkDaysOff } from "../../planner/sharedBoard.ts";
import { SHARED_DATA } from "../../planner/sharedFixtures.ts";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { DaysOffRanges } from "./DaysOffRanges.tsx";

const FROM = parseDay("2026-12-07") as Day;
const x = (day: Day): number => dayX(day, FROM, 80);
const WIDTH = x(parseDay("2027-02-20") as Day);

const meta = {
  title: "Layout/DaysOffRanges",
  component: DaysOffRanges,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 8 },
  },
  // The rows sit in the board's columns: the board sets these two variables.
  decorators: [
    (Story) => (
      <div
        style={
          {
            width: 920,
            overflowX: "auto",
            ["--label-width" as string]: "150px",
            ["--days-width" as string]: `${String(WIDTH)}px`,
          } as React.CSSProperties
        }
      >
        <Story />
      </div>
    ),
  ],
  args: {
    person: "You",
    x,
    width: WIDTH,
    check: (range) => checkDaysOff(SHARED_DATA, "you", range),
  },
} satisfies Meta<typeof DaysOffRanges>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { args: { ranges: [] } };

/** Two ranges; the second is in Team A only (amber). */
export const Ranges: Story = {
  args: {
    ranges: [
      { start: "2026-12-24", end: "2027-01-01", text: "Dec 24 – Jan 1 · 7 days" },
      {
        start: "2027-01-11",
        end: "2027-01-15",
        text: "Jan 11 – 15 · 5 days",
        warning: "only in Team A",
      },
    ],
  },
};

/** Two dates typed: the outline previews the range on the axis. */
export const Adding: Story = {
  args: {
    ranges: Ranges.args?.ranges ?? [],
    initialAdding: { start: "2026-12-22", end: "2027-01-06" },
  },
};

/** The end is before the start: red fields, a message, Add off. */
export const InvalidRange: Story = {
  args: {
    ranges: Ranges.args?.ranges ?? [],
    initialAdding: { start: "2027-01-06", end: "2026-12-22" },
  },
};

/** A part after the teams' last sprint (Jan 29) is named: it is not written. */
export const BeyondLastSprint: Story = {
  args: {
    ranges: Ranges.args?.ranges ?? [],
    initialAdding: { start: "2027-02-08", end: "2027-02-16" },
  },
};
