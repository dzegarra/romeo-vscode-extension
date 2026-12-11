import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import type { Cadence, CadenceSprint } from "../../../core/planner/cadences.ts";
import { parseDay, type Day } from "../../../core/planner/dates.ts";
import { componentDocs } from "../storyFrames.tsx";
import { PlannerAxis } from "./PlannerAxis.tsx";

const meta = {
  title: "Layout/PlannerAxis",
  component: PlannerAxis,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 8 },
  },
  // The planner panel is 600 px or more: the stories use 1200.
  decorators: [
    (Story) => (
      <div style={{ width: 1200, overflowX: "auto", border: "1px solid var(--hairline)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PlannerAxis>;
export default meta;
type Story = StoryObj<typeof meta>;

const day = (iso: string): Day => parseDay(iso) ?? 0;
const START = day("2026-11-16");
const END = day("2027-02-07");
const TODAY = day("2026-12-10");

/** `count` sprints of `length` days every `period` days from `first`, numbered from `n`; those from `dated` on are projected. */
function run(
  name: string,
  n: number,
  first: string,
  length: number,
  period: number,
  count: number,
  dated: number,
): CadenceSprint[] {
  return Array.from({ length: count }, (_, i): CadenceSprint => {
    const start = day(first) + i * period;
    return {
      start,
      end: start + length - 1,
      label: `${name} ${String(n + i)}`,
      members: [],
      ...(i >= dated ? { projected: true as const } : {}),
    };
  });
}
const cadence = (teams: string[], sprints: CadenceSprint[]): Cadence => ({
  key: teams.join(),
  teams,
  sprints,
});

const twoWeeks = cadence(["Team A", "Team B"], run("Sprint", 41, "2026-11-16", 12, 14, 6, 4));
const threeWeeks = cadence(
  ["Team C"],
  [
    ...run("Iteration", 12, "2026-11-09", 19, 21, 3, 3),
    // A gap: the next sprint starts a week after the weekend
    ...run("Iteration", 15, "2027-01-18", 19, 21, 1, 1),
  ],
);
const shortOnes = cadence(["Team D"], run("Sprint", 7, "2026-11-09", 12, 14, 7, 5));

export const OneCadence: Story = {
  args: {
    cadences: [twoWeeks],
    releaseStart: START,
    releaseEnd: END,
    pxPerWeek: 80,
    today: TODAY,
    summary: "2 teams",
  },
};

export const ThreeCadences: Story = {
  args: { ...OneCadence.args, cadences: [twoWeeks, threeWeeks, shortOnes], summary: "4 teams" },
};

/** Sprints that do not exist yet: dashed bracket, hatched. */
export const Projected: Story = {
  args: {
    ...OneCadence.args,
    cadences: [cadence(["Team A", "Team B"], run("Sprint", 41, "2026-11-16", 12, 14, 6, 1))],
  },
};

/** Today inside the second sprint: link name, 2 px bracket, tinted header. */
export const Current: Story = {
  args: { ...OneCadence.args, today: day("2026-12-02") },
};

/** Below 80 px a week: short names, the end day, months only. */
export const EagleView: Story = {
  args: {
    cadences: [
      cadence(["Team A", "Team B"], run("Sprint", 41, "2026-11-16", 12, 14, 12, 4)),
      cadence(["Team C"], run("Iteration", 12, "2026-11-09", 19, 21, 8, 3)),
    ],
    releaseStart: START,
    releaseEnd: day("2027-05-02"),
    pxPerWeek: 40,
    today: TODAY,
    summary: "3 teams",
  },
};

/** Two areas with a sprint of the same name: the brackets carry the unique names "R1 / Sprint 6" and "R2 / Sprint 6". */
export const CollidingNames: Story = {
  args: {
    ...OneCadence.args,
    cadences: [
      cadence(["R1 Team"], run("R1 / Sprint", 6, "2026-11-16", 12, 14, 5, 3)),
      cadence(["R2 Team"], run("R2 / Sprint", 6, "2026-11-17", 12, 14, 5, 3)),
    ],
    pxPerWeek: 80,
    summary: "2 teams",
  },
};
