import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { CoverageBadge } from "../CoverageBadge/CoverageBadge.tsx";
import { RunTimesChart, type RunColumn } from "./RunTimesChart.tsx";

const MINUTE = 60 * 1000;
const runs: RunColumn[] = (
  [
    [3, 41, "green"],
    [8, 34, "green"],
    [2, 46, "green"],
    [22, 44, "green"],
    [5, 38, "red"],
    [4, 47, "green"],
    [11, 52, "amber"],
    [134, 54, "green"],
    [6, 52, "green"],
    [9, 37, "red"],
    [3, 49, "green"],
    [14, 21, "blue"],
  ] as const
).map(([wait, run, tone], index) => ({
  id: 73800 + index,
  waitMs: wait * MINUTE,
  runMs: run * MINUTE,
  tone,
  label: `Run ${String(73800 + index)} · waited ${String(wait)}m · ran ${String(run)}m`,
}));

const meta = {
  title: "Components/RunTimesChart",
  component: RunTimesChart,
  args: { runs, scaleMs: 100 * MINUTE, label: "Last 12 runs: waited vs ran" },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 12, width: 300 },
  },
} satisfies Meta<typeof RunTimesChart>;
export default meta;
type Story = StoryObj<typeof meta>;

export const LastRuns: Story = {};
export const Tall: Story = { args: { height: 40 } };
/** Four green runs, no failure. */
export const NoFailures: Story = { args: { runs: runs.slice(0, 4) } };
/** The failures among the runs: red columns. */
export const Failures: Story = { args: { runs: runs.filter((run) => run.tone === "red") } };
/** No run yet: nothing drawn. */
export const NoRuns: Story = { args: { runs: [] } };
/** As the branch area draws it: the chart with the coverage of the newest green run at its right. */
export const WithCoverage: Story = {
  render: (args) => (
    <span style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
      <RunTimesChart {...args} />
      <CoverageBadge percent={65.6} level="fair" labelled strong />
    </span>
  ),
};
