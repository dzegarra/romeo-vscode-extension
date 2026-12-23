import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { Theme } from "../../../design/bundle/Theme.tsx";
import { buildAxis } from "../../core/timeline/axis.ts";
import type { Cadence, CadenceSprint } from "../../core/planner/cadences.ts";
import { parseDay, type Day } from "../../core/planner/dates.ts";
import { dayX, LABEL_W } from "../../core/planner/geometry.ts";
import { PeopleBoard, type PeopleBoardProps } from "./PeopleBoard/PeopleBoard.tsx";
import { TimelineHeader as PeopleHeader } from "./PeopleBoard/PeopleBoard.stories.tsx";
import { NowLine as PlannerNowLine } from "./PlannerAxis/NowLine.tsx";
import { PlannerAxis } from "./PlannerAxis/PlannerAxis.tsx";
import frame from "./TimelineAxis/TimelineAxisFrame.module.css";
import { gridVars } from "./TimelineAxis/grid.ts";
import { DaysOffLayer, TimelineAxis, TimelineGrid } from "./TimelineAxis/TimelineAxis.tsx";
import { PlannerCells } from "./PlannerCells/PlannerCells.tsx";
import { SharedCapacity, type SharedCapacityProps } from "./SharedCapacity/SharedCapacity.tsx";
import { Overview as SharedOverview } from "./SharedCapacity/SharedCapacity.stories.tsx";

/**
 * 058: temporary comparisons, one story per role. Each shows the real pieces of the role from every
 * board, at 700 px in dark and light, with their sizes and the nearest token step of each off-scale
 * value. The owner picks the piece that stays (spec "Decisions per role"); the story goes when the
 * role is done.
 */
const meta = {
  title: "Board/Compare",
  parameters: { boardsUI: { hidden: true } },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const W = 700;

/** A piece in both themes, one under the other, at the panel width. */
function Both({ height, children }: { height?: number; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      {(["dark", "light"] as const).map((theme) => (
        <div key={theme} className="flex flex-col gap-1">
          <span className="text-caption text-fg-subtle">{theme}</span>
          <Theme theme={theme}>
            <div
              className="overflow-hidden border border-hairline bg-[var(--page,var(--bg))]"
              style={{ width: W, ...(height ? { height } : {}) }}
            >
              {children}
            </div>
          </Theme>
        </div>
      ))}
    </div>
  );
}

function Piece({
  letter,
  name,
  boards,
  height,
  children,
}: {
  letter: string;
  name: string;
  boards: string;
  height?: number;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="m-0 text-heading font-semibold">
        {letter}. {name}
      </h2>
      <p className="m-0 text-meta text-fg-muted">Used by: {boards}</p>
      <Both {...(height ? { height } : {})}>{children}</Both>
    </section>
  );
}

/** The property table: one row per property, one column per piece. "a → b" is today's value and its token step. */
function Sizes({ heads, rows }: { heads: string[]; rows: [string, ...string[]][] }) {
  return (
    <table className="border-collapse text-meta" style={{ maxWidth: 1100 }}>
      <thead>
        <tr>
          <th className="border-b border-hairline-strong px-2 py-1 text-left text-fg-muted" />
          {heads.map((h) => (
            <th
              key={h}
              className="border-b border-hairline-strong px-2 py-1 text-left font-semibold"
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(([what, ...cells]) => (
          <tr key={what}>
            <td className="border-b border-hairline px-2 py-1 align-top font-medium whitespace-nowrap text-fg-muted">
              {what}
            </td>
            {cells.map((c, i) => (
              <td key={i} className="border-b border-hairline px-2 py-1 align-top">
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ---------------------------------------------------------------- A. Sprint timeline

const NOW = new Date(2026, 11, 2, 10, 30);
const timelineAxis = buildAxis({
  iterations: [
    { id: "7", name: "Sprint 7", start: "2026-11-16", finish: "2026-11-27" },
    { id: "8", name: "Sprint 8", start: "2026-11-30", finish: "2026-12-11" },
  ],
  mergeSprints: false,
  workingDays: [1, 2, 3, 4, 5],
  now: NOW,
  showWeekends: false,
});

function TimelinePiece() {
  if (!timelineAxis) return null;
  const dayWidth = 40;
  return (
    <div className="overflow-x-auto">
      <div className={frame.frame} style={gridVars(dayWidth, timelineAxis.days.length)}>
        <TimelineAxis axis={timelineAxis} dayWidth={dayWidth} />
        <div className={frame.body}>
          <TimelineGrid axis={timelineAxis} dayWidth={dayWidth} />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- B. Release planner, Members capacity

const day = (iso: string): Day => parseDay(iso) ?? 0;
const START = day("2026-11-16");
const END = day("2027-01-10");
const TODAY = day("2026-12-02");
const sprints = (count: number, dated: number): CadenceSprint[] =>
  Array.from({ length: count }, (_, i): CadenceSprint => {
    const start = START + i * 14;
    return {
      start,
      end: start + 11,
      label: `Sprint ${String(41 + i)}`,
      members: [],
      ...(i >= dated ? { projected: true as const } : {}),
    };
  });
const cadence: Cadence = { key: "ab", teams: ["Team A", "Team B"], sprints: sprints(4, 2) };

function PlannerPiece() {
  const pxPerWeek = 80;
  return (
    <div className="overflow-x-auto">
      <PlannerAxis
        cadences={[cadence]}
        releaseStart={START}
        releaseEnd={END}
        pxPerWeek={pxPerWeek}
        today={TODAY}
        summary="2 teams"
      />
      <div className="relative" style={{ height: 96 }}>
        <PlannerNowLine x={LABEL_W + dayX(TODAY + 0.5, START, pxPerWeek)} overCards />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- C. Capacity planner By team / By person

function PeoplePiece() {
  return <PeopleBoard {...(PeopleHeader.args as PeopleBoardProps)} />;
}

// ---------------------------------------------------------------- Axis and today line

const AXIS_HEADS = ["A · TimelineAxis", "B · PlannerAxis", "C · PeopleBoard's header + AxisDates"];
const AXIS_ROWS: [string, ...string[]][] = [
  [
    "Boards",
    "Sprint timeline",
    "Release planner; Capacity planner › Members capacity",
    "Capacity planner › By team, By person",
  ],
  [
    "Sprint row",
    "24 px per stacked lane (bracket 18 → 16)",
    "30 → 28 (--row); eagle zoom 44 → 48",
    "28 (--row) ✓",
  ],
  [
    "Sprint name",
    "11 px sans 500, as written",
    "11 px display 600, UPPERCASE, +0.04em",
    "11 px display 600, UPPERCASE, +0.04em",
  ],
  ["Sprint dates", "11 px muted, + “N days left” on the current one", "11 px muted", "11 px muted"],
  [
    "Bracket",
    "4 px, 1 px line; ticks 5 → 4",
    "5 → 4 px, 2 px above it; ticks 5 → 4",
    "5 → 4 px, 3 → 4 px from the bottom",
  ],
  [
    "Current sprint",
    "link name 600, 2 px link bracket, no tint",
    "link name, 2 px link bracket, 7 % link tint",
    "link name, 2 px link bracket, 7 % link tint",
  ],
  ["Projected sprint", "—", "muted name, dashed bracket, hatched", "—"],
  ["Gap between sprints", "—", "dashed box “No sprint”, radius-sm", "—"],
  [
    "Date row",
    "a cell per day, 30 → 28 (--row); 11 px mono 500 day labels; week lines",
    "20 → 24 px (or 16); months 11 px sans 600 (line 18 → 16); Monday ticks 5 → 4 and numbers 10 px mono",
    "the same AxisDates as B, without Mondays",
  ],
  [
    "Today on the axis",
    "day label amber 600; “NOW” chip 11 px mono, radius-xs, hangs 7 → 8 px under the axis",
    "date chip “Dec 2” 11 px sans 600 on warning-soft, radius-sm, in the date row",
    "as B",
  ],
  [
    "Today line",
    "own NowLine: 2 px amber, the body only; + 7 % amber column for today",
    "own NowLine: 2 px amber, date row and lanes",
    "B's NowLine",
  ],
  [
    "Label column",
    "none in the axis (the page's corner)",
    "200 px, team badges, caption",
    "resizable, team badges (sm)",
  ],
  [
    "Extras",
    "who-is-off avatars strip, OFF marks, weekend bands",
    "drop states (blue / red) while dragging",
    "—",
  ],
  [
    "Zoom",
    "dense below 40 px a day: week starts only",
    "eagle below 80 px a week: “S41”, end day, months only",
    "fixed",
  ],
];

/** Role 1: the axis and the today line of the four boards. */
export const Axis: Story = {
  render: () => (
    <div className="flex flex-col gap-6">
      <Sizes heads={AXIS_HEADS} rows={AXIS_ROWS} />
      <Piece letter="A" name="TimelineAxis + TimelineGrid" boards="Sprint timeline">
        <TimelinePiece />
      </Piece>
      <Piece
        letter="B"
        name="PlannerAxis + its NowLine"
        boards="Release planner; Capacity planner › Members capacity"
      >
        <PlannerPiece />
      </Piece>
      <Piece
        letter="C"
        name="PeopleBoard's sprint header + AxisDates"
        boards="Capacity planner › By team, By person"
        height={150}
      >
        <PeoplePiece />
      </Piece>
    </div>
  ),
};

// ---------------------------------------------------------------- Role 2: background grid and days off

const gridAxis = buildAxis({
  iterations: [
    { id: "7", name: "Sprint 7", start: "2026-11-16", finish: "2026-11-27" },
    { id: "8", name: "Sprint 8", start: "2026-11-30", finish: "2026-12-11" },
  ],
  mergeSprints: false,
  workingDays: [1, 2, 3, 4, 5],
  now: NOW,
  showWeekends: true,
});

/** A: the Sprint timeline's grid with weekends shown, and a person's days off (We 25 – Fr 27) hatched over the rows. */
function TimelineGridPiece() {
  if (!gridAxis) return null;
  const dayWidth = 40;
  const from = gridAxis.days.findIndex((d) => d.date === "2026-11-25");
  return (
    <div className="overflow-x-auto">
      <div className={frame.frame} style={gridVars(dayWidth, gridAxis.days.length)}>
        <TimelineAxis axis={gridAxis} dayWidth={dayWidth} />
        <div className={frame.body}>
          <TimelineGrid axis={gridAxis} dayWidth={dayWidth} />
          <DaysOffLayer
            spans={[{ from, to: from + 3, days: 3, title: "User 2 · off We 25 – Fr 27" }]}
          />
        </div>
      </div>
    </div>
  );
}

/** B: the Release planner's lane backdrop under its axis: sprint lines, the current band, projected hatching, a gap. */
const gapCadence: Cadence = {
  key: "ab",
  teams: ["Team A", "Team B"],
  sprints: [...sprints(2, 2), ...sprints(4, 2).slice(3)],
};
function PlannerCellsPiece() {
  const pxPerWeek = 80;
  return (
    <div className="overflow-x-auto">
      <PlannerAxis
        cadences={[gapCadence]}
        releaseStart={START}
        releaseEnd={END}
        pxPerWeek={pxPerWeek}
        today={TODAY}
        summary="2 teams"
      />
      <div className="relative flex" style={{ height: 96 }}>
        <div className="flex-none border-r border-hairline-strong" style={{ width: LABEL_W }} />
        <div className="relative flex-none" style={{ width: dayX(END + 1, START, pxPerWeek) }}>
          <PlannerCells
            sprints={gapCadence.sprints}
            releaseStart={START}
            pxPerWeek={pxPerWeek}
            today={TODAY}
          />
        </div>
        <PlannerNowLine x={LABEL_W + dayX(TODAY + 0.5, START, pxPerWeek)} overCards />
      </div>
    </div>
  );
}

/** D: Members capacity, whose lanes draw a line every week. */
function SharedPiece() {
  return <SharedCapacity {...(SharedOverview.args as SharedCapacityProps)} />;
}

const GRID_HEADS = [
  "A · TimelineGrid + DaysOffLayer",
  "B · PlannerCells",
  "C · PeopleBoard's dividers",
  "D · SharedCapacity's lane grid",
];
const GRID_ROWS: [string, ...string[]][] = [
  [
    "Boards",
    "Sprint timeline",
    "Release planner",
    "Capacity planner › By team, By person",
    "Capacity planner › Members capacity",
  ],
  ["Day lines", "every day, fg 4 %", "—", "—", "—"],
  [
    "Week lines",
    "each week start, hairline-strong",
    "—",
    "—",
    "every 7 days, hairline (CSS gradient)",
  ],
  ["Sprint lines", "—", "each sprint start, hairline", "each sprint start, hairline", "—"],
  ["Weekends, team days off", "band, fg 8 % (the same value as the axis)", "—", "—", "—"],
  [
    "Today",
    "amber 7 % column + the now line",
    "the now line",
    "the now line",
    "the now line (in the axis)",
  ],
  ["Current sprint", "—", "link 6 % band, link 35 % edges", "— (header only)", "—"],
  ["Projected sprint", "—", "hatch 135°, fg 9 %, 1 px every 6 px", "—", "—"],
  ["Gap", "—", "dashed hairline-strong edges, “No sprint” caption at the bottom", "—", "—"],
  ["The past", "—", "—", "—", "dimmed: page colour 55 % over days before today"],
  ["Release end", "—", "—", "—", "dashed fg-subtle line, “<release> ends” caption"],
  [
    "A person's days off",
    "hatch 45°, fg 9 %, 3 → 4 px every 7 → 8 px, over bg 35 %",
    "—",
    "— (a note in the cell)",
    "an editable band per person: a bar (role 4), not background",
  ],
];

/** Role 2: what the boards draw behind their rows. */
export const Grid: Story = {
  render: () => (
    <div className="flex flex-col gap-6">
      <Sizes heads={GRID_HEADS} rows={GRID_ROWS} />
      <Piece letter="A" name="TimelineGrid + DaysOffLayer" boards="Sprint timeline">
        <TimelineGridPiece />
      </Piece>
      <Piece letter="B" name="PlannerCells" boards="Release planner">
        <PlannerCellsPiece />
      </Piece>
      <Piece
        letter="C"
        name="PeopleBoard's sprint dividers"
        boards="Capacity planner › By team, By person"
        height={260}
      >
        <PeoplePiece />
      </Piece>
      <Piece
        letter="D"
        name="SharedCapacity's lane grid"
        boards="Capacity planner › Members capacity"
        height={260}
      >
        <SharedPiece />
      </Piece>
    </div>
  ),
};
