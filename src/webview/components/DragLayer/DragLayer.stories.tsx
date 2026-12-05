import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import type { Day } from "../../../core/planner/dates.ts";
import { cadenceSlots } from "../../../core/planner/slots.ts";
import { LaneLabel } from "../LaneLabel/LaneLabel.tsx";
import { PlannerBoard } from "../PlannerBoard/PlannerBoard.tsx";
import { fixture, TODAY, START, END } from "../TeamsBoard/teamsFixture.ts";
import { DragLayer, dropAxis, type DragLayerProps, type DropView } from "./DragLayer.tsx";

const meta = {
  title: "Layout/DragLayer",
  component: DragLayer,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 8 },
  },
} satisfies Meta<typeof DragLayer>;
export default meta;
type Story = StoryObj<typeof meta>;

const { cadences, layout, sprintsOf } = fixture({});
const lane = layout.lanes[0];

/** The board with a drop on its first lane. */
function Board({
  view,
  ghost,
  start = START,
}: {
  view: DropView;
  ghost: DragLayerProps["ghost"];
  /** The first day of the board: later, to bring a late sprint into a narrow window. */
  start?: Day;
}) {
  return (
    <div style={{ width: 1200, overflowX: "auto", border: "1px solid var(--hairline)" }}>
      <PlannerBoard
        cadences={cadences}
        releaseStart={START}
        releaseEnd={END}
        pxPerWeek={80}
        today={TODAY}
        summary="3 teams"
        height={layout.height}
        drop={dropAxis(view)}
        lanes={layout.lanes.map((box) => ({
          box,
          sprints: sprintsOf(box.name),
          label: <LaneLabel name={box.name} sub="Lane label" />,
        }))}
      >
        {lane && (
          <DragLayer
            view={view}
            lane={lane}
            releaseStart={start}
            pxPerWeek={80}
            {...(ghost ? { ghost } : {})}
          />
        )}
      </PlannerBoard>
    </div>
  );
}

const sprint = (i: number) => sprintsOf(lane?.name ?? "")[i];
/** The slot of the i-th sprint: as the axis and the lane backdrop draw it (to the day before the next, over the weekend). */
const sprintDays = (i: number) => {
  const slot = cadenceSlots(sprintsOf(lane?.name ?? "")).slots[i];
  return { from: slot?.from ?? START, to: slot?.to ?? START };
};
const base = { lane: lane?.name ?? "", day: sprint(2)?.start ?? START };
const ghostAt = { left: 420, top: 70, width: 150, title: "Export orders: CSV" };

/** Over a sprint that exists: the lane's days and its header in blue, the label says where. */
export const Allowed: Story = {
  args: { view: {} as DropView, lane: lane ?? { y: 0, h: 0 }, releaseStart: START, pxPerWeek: 80 },
  render: () => (
    <Board
      ghost={ghostAt}
      view={{
        ...base,
        zone: sprintDays(2),
        headerDay: sprint(2)?.start ?? START,
        refused: false,
        text: `Drop: ${sprint(2)?.label ?? ""} · 10 wd`,
      }}
    />
  ),
};

/** Over a sprint that is not created yet: red, with the reason. */
export const Projected: Story = {
  args: Allowed.args ?? {},
  render: () => {
    const projected = sprintsOf(lane?.name ?? "").findIndex((s) => s.projected);
    const i = projected < 0 ? 3 : projected;
    return (
      <Board
        start={(sprint(i)?.start ?? START) - 14}
        ghost={{ ...ghostAt, left: 560 }}
        view={{
          ...base,
          zone: sprintDays(i),
          headerDay: sprint(i)?.start ?? START,
          refused: true,
          text: `${sprint(i)?.label ?? ""} does not exist yet.`,
        }}
      />
    );
  },
};

/** Where no sprint of the team is, or the sprint it is in: red, the card goes back. */
export const Refused: Story = {
  args: Allowed.args ?? {},
  render: () => (
    <Board
      ghost={{ ...ghostAt, left: 300 }}
      view={{
        ...base,
        zone: sprintDays(1),
        headerDay: sprint(1)?.start ?? START,
        refused: true,
        text: `It is already in ${sprint(1)?.label ?? ""}.`,
      }}
    />
  ),
};
