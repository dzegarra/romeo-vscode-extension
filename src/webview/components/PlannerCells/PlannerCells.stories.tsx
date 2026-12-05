import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import type { CadenceSprint } from "../../../core/planner/cadences.ts";
import { parseDay, type Day } from "../../../core/planner/dates.ts";
import { PlannerCells } from "./PlannerCells.tsx";

const d = (iso: string): Day => parseDay(iso) as Day;
const sprint = (label: string, from: string, to: string, projected?: true): CadenceSprint => ({
  label,
  start: d(from),
  end: d(to),
  members: [],
  ...(projected ? { projected } : {}),
});

const START = d("2026-11-16");
const TODAY = d("2026-12-10");
const WEEK = 80;

const sprints41 = [
  sprint("Sprint 41", "2026-11-16", "2026-11-27"),
  sprint("Sprint 42", "2026-11-30", "2026-12-11"),
  sprint("Sprint 43", "2026-12-14", "2026-12-25"),
  sprint("Sprint 44", "2026-12-28", "2027-01-08"),
  sprint("Sprint 45", "2027-01-11", "2027-01-22", true),
  sprint("Sprint 46", "2027-01-25", "2027-02-05", true),
];
const iterations = [
  sprint("Iteration 12", "2026-11-09", "2026-11-27"),
  sprint("Iteration 13", "2026-11-30", "2026-12-18"),
  sprint("Iteration 14", "2026-12-21", "2027-01-08"),
  sprint("Iteration 15", "2027-01-18", "2027-02-05"),
];
const sprints7 = [
  sprint("Sprint 7", "2026-11-09", "2026-11-20"),
  sprint("Sprint 8", "2026-11-23", "2026-12-04"),
  sprint("Sprint 9", "2026-12-07", "2026-12-18"),
  sprint("Sprint 10", "2026-12-21", "2027-01-01"),
  sprint("Sprint 11", "2027-01-04", "2027-01-15"),
  sprint("Sprint 12", "2027-01-18", "2027-01-29", true),
  sprint("Sprint 13", "2027-02-01", "2027-02-12", true),
];

/** A lane at the width of the board: 1200 px, the label column included. */
function Lane({ name, sprints }: { name: string; sprints: CadenceSprint[] }) {
  return (
    <div style={{ display: "flex", height: 74, borderBottom: "1px solid var(--hairline)" }}>
      <div
        style={{
          flex: "none",
          width: 200,
          padding: "0 12px",
          display: "flex",
          alignItems: "center",
          borderRight: "1px solid var(--hairline-strong)",
          color: "var(--fg-muted)",
        }}
      >
        {name}
      </div>
      <div style={{ position: "relative", flex: 1 }}>
        <PlannerCells sprints={sprints} releaseStart={START} pxPerWeek={WEEK} today={TODAY} />
      </div>
    </div>
  );
}

const board = (Story: () => ReactNode) => (
  <div
    style={{ width: 1162, border: "1px solid var(--hairline)", borderRadius: "var(--radius-md)" }}
  >
    <Story />
  </div>
);

const meta = {
  title: "Layout/PlannerCells",
  decorators: [board],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column" },
  },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Two teams on one cadence: the same lines, the current sprint banded, projected sprints hatched. */
export const OneCadence: Story = {
  render: () => (
    <>
      <Lane name="Team A" sprints={sprints41} />
      <Lane name="Team B" sprints={sprints41} />
    </>
  ),
};

/** Each lane draws the sprints of its own team. */
export const MixedCadences: Story = {
  render: () => (
    <>
      <Lane name="Team A" sprints={sprints41} />
      <Lane name="Team C" sprints={iterations} />
      <Lane name="Team D" sprints={sprints7} />
    </>
  ),
};

/** Working days between two sprints: dashed edges and "No sprint". */
export const Gap: Story = {
  render: () => <Lane name="Team C" sprints={iterations} />,
};
