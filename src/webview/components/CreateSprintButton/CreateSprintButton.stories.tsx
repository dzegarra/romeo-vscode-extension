import type { Meta, StoryObj } from "@storybook/react-vite";
import { buildTimeScale } from "../../../core/board/timeScale.ts";
import { rowsOfCadences } from "../../../core/board/sprintRows.ts";
import { parseDay, type Day } from "../../../core/planner/dates.ts";
import { createSprintAction, creatingRanges, type SprintAt } from "../../planner/sprintCells.tsx";
import type { Cadence } from "../../plannerProtocol.ts";
import { BoardAxis } from "../BoardAxis/BoardAxis.tsx";
import { componentDocs } from "../storyFrames.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import readme from "./README.md?raw";

const d = (iso: string): Day => parseDay(iso) as Day;
const FROM = d("2026-12-28");
const LABELS = 200;

/** A cadence of `weeks`-week sprints from Dec 28; the first is created, the rest projected. */
const cadence = (key: string, teams: string[], names: string[], weeks: number): Cadence => ({
  key,
  teams,
  sprints: names.map((name, i) => ({
    name,
    start: FROM + i * weeks * 7,
    end: FROM + i * weeks * 7 + weeks * 7 - 3,
    ...(i > 0 ? { projected: true as const } : {}),
  })),
});
const numbered = (word: string, from: number, count: number): string[] =>
  Array.from({ length: count }, (_, i) => `${word} ${String(from + i)}`);

const AB = cadence("ab", ["Team A", "Team B"], numbered("Sprint", 7, 7), 2);
const C = cadence("c", ["Team C"], numbered("Iteration", 14, 5), 3);
/** No number to raise: the projected sprints have no label. */
const NO_NUMBER = cadence("m", ["Team C"], ["March A", "", ""], 3);
const WEEKLY = cadence("w", ["Team D"], numbered("Sprint", 7, 12), 1);

interface Props {
  cadences: Cadence[];
  pxPerWeek: number;
  editing?: boolean;
  opening?: SprintAt;
  creating?: SprintAt & { count: number };
  /** The first day of the axis; by default the first sprint's. */
  from?: Day;
}

function Axis({ cadences, pxPerWeek, editing = true, opening, creating, from = FROM }: Props) {
  const scale = buildTimeScale({ from, to: from + 16 * 7 - 1, pxPerDay: pxPerWeek / 7 });
  const rows = rowsOfCadences(
    cadences.map((c) => ({
      ...c,
      sprints: c.sprints.map((sprint) => ({ ...sprint, label: sprint.name, members: [] })),
    })),
  );
  return (
    <div className="w-175 overflow-hidden border border-hairline">
      <BoardAxis
        scale={scale}
        rows={rows}
        labelWidth={LABELS}
        rowSlot={(row) => row.teams.map((name) => <TeamBadge key={name} name={name} />)}
        ranges={creatingRanges(cadences, creating)}
        {...(editing
          ? {
              cellAction: createSprintAction(cadences, {
                ...(opening ? { opening } : {}),
                onOpen: () => {},
              }),
            }
          : {})}
      />
    </div>
  );
}

// Drawn in an axis: the button is the content of a cell.
const meta = {
  title: "Planner/CreateSprintButton",
  component: Axis,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", padding: 8 },
  },
  args: { cadences: [AB], pxPerWeek: 80 },
} satisfies Meta<typeof Axis>;
export default meta;
type Story = StoryObj<typeof meta>;

const light = { globals: { theme: "light" } } as const;
const at = (args: Props) => ({ args });
/** Holds the look of hover or focus on the cell, which a screenshot cannot. */
const force =
  (look: "hover" | "focus", index = 0) =>
  async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    canvasElement
      .querySelectorAll("button")
      [index]?.closest("[title]")
      ?.setAttribute("data-force", look);
  };

/** At rest: every projected sprint looks as when locked, and is a button. */
export const Rest: Story = at({ cadences: [AB, C], pxPerWeek: 80 });
export const RestLight: Story = { ...Rest, ...light };

/** Hover at 120 px a week: the name stays, "+" in place of the dates. */
export const Wide: Story = {
  ...at({ cadences: [AB, C], pxPerWeek: 120 }),
  play: force("hover"),
};
export const WideLight: Story = { ...Wide, ...light };

/** Hover at 80 px a week. */
export const Words: Story = { ...at({ cadences: [AB], pxPerWeek: 80 }), play: force("hover") };
export const WordsLight: Story = { ...Words, ...light };

/** Hover on a sprint with no number to raise. */
export const NoNumber: Story = {
  ...at({ cadences: [NO_NUMBER], pxPerWeek: 80 }),
  play: force("hover"),
};
export const NoNumberLight: Story = { ...NoNumber, ...light };

/** Hover on a later sprint, with those before it not created. */
export const Later: Story = {
  ...at({ cadences: [AB], pxPerWeek: 80, from: d("2027-01-11") }),
  play: force("hover", 2),
};
export const LaterLight: Story = { ...Later, ...light };

/** Hover at 40 px a week, the tall row: "+" under or beside the name. */
export const Narrow: Story = {
  ...at({ cadences: [AB], pxPerWeek: 40, from: d("2026-12-07") }),
  play: force("hover"),
};
export const NarrowLight: Story = { ...Narrow, ...light };

/** Hover on one-week sprints in a normal row: the name is cut for "+". */
export const NarrowRow: Story = {
  ...at({ cadences: [WEEKLY], pxPerWeek: 68 }),
  play: force("hover"),
};
export const NarrowRowLight: Story = { ...NarrowRow, ...light };

export const Focus: Story = { ...at({ cadences: [AB], pxPerWeek: 80 }), play: force("focus") };
export const FocusLight: Story = { ...Focus, ...light };

/** The one read before the dialog: a spinner in place of "+". */
export const Opening: Story = at({
  cadences: [AB],
  pxPerWeek: 80,
  opening: { cadence: "ab", start: FROM + 14 },
});
export const OpeningLight: Story = { ...Opening, ...light };

/** The sprints of a running creation: no hatch, a solid bracket, a spinner. */
export const Creating: Story = at({
  cadences: [AB],
  pxPerWeek: 80,
  creating: { cadence: "ab", start: FROM + 14, count: 2 },
});
export const CreatingLight: Story = { ...Creating, ...light };

/** Locked, in the Capacity planner, and while a card is dragged: the cell as it is. */
export const Locked: Story = at({ cadences: [AB], pxPerWeek: 80, editing: false });
export const LockedLight: Story = { ...Locked, ...light };
