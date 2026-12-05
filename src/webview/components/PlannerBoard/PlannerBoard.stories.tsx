import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { LaneLabel } from "../LaneLabel/LaneLabel.tsx";
import { fixture, TODAY, START, END } from "../TeamsBoard/teamsFixture.ts";
import { PlannerBoard } from "./PlannerBoard.tsx";

const meta = {
  title: "Layout/PlannerBoard",
  component: PlannerBoard,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ width: 1200, overflowX: "auto", border: "1px solid var(--hairline)" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PlannerBoard>;
export default meta;
type Story = StoryObj<typeof meta>;

const { cadences, layout, sprintsOf } = fixture({});

/** Two lanes over their sprints, with today's line; no cards. */
export const Frame: Story = {
  args: {
    cadences,
    releaseStart: START,
    releaseEnd: END,
    pxPerWeek: 80,
    today: TODAY,
    summary: "3 teams",
    height: layout.height,
    lanes: layout.lanes.map((box) => ({
      box,
      sprints: sprintsOf(box.name),
      label: <LaneLabel name={box.name} sub="Lane label" />,
    })),
  },
};
