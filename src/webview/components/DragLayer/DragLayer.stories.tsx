import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import type { Day } from "../../../core/planner/dates.ts";
import { cadenceSlots } from "../../../core/planner/slots.ts";
import { featureDropTarget } from "../../../core/planner/drop.ts";
import type { TeamSprint } from "../../../core/planner/release.ts";
import { LaneLabel } from "../LaneLabel/LaneLabel.tsx";
import { PlannerBoard } from "../PlannerBoard/PlannerBoard.tsx";
import { fixture, TODAY, START, END } from "../TeamsBoard/teamsFixture.ts";
import {
  DragLayer,
  dropAxis,
  dropLanes,
  type DragLayerProps,
  type DropView,
} from "./DragLayer.tsx";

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
    <div style={{ width: 600, overflowX: "hidden", border: "1px solid var(--hairline)" }}>
      <PlannerBoard
        cadences={cadences}
        releaseStart={start}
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
        {dropLanes(view).map((v, i) => {
          const box = layout.lanes.find((l) => l.name === v.lane) ?? lane;
          return box ? (
            <DragLayer
              key={v.lane}
              view={v}
              lane={box}
              releaseStart={start}
              pxPerWeek={80}
              {...(ghost && i === 0 ? { ghost } : {})}
            />
          ) : null;
        })}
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
/** A board that starts a week before the i-th sprint: the 600 px panel shows it. */
const before = (i: number): Day => (sprint(i)?.start ?? START) - 7;
const base = { lane: lane?.name ?? "", day: sprint(2)?.start ?? START };
const ghostAt = { left: 300, top: 70, width: 150, title: "Export orders: CSV" };

/** Over a sprint that exists: the lane's days and its header in blue, the label says where. */
export const Allowed: Story = {
  args: { view: {} as DropView, lane: lane ?? { y: 0, h: 0 }, releaseStart: START, pxPerWeek: 80 },
  render: () => (
    <Board
      start={before(2)}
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
        start={before(i)}
        ghost={ghostAt}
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
      start={before(1)}
      ghost={ghostAt}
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

/** A Feature card dragged: the view `featureDropTarget` gives for the card grabbed in sprint 1 and held at `day`. */
function featureView(day: Day, featureLane = lane?.name ?? ""): DropView {
  const name = lane?.name ?? "";
  const sprints: TeamSprint[] = sprintsOf(name).map((x) => ({
    team: name,
    path: x.label,
    name: x.label,
    start: x.start,
    end: x.end,
    ...(x.projected ? { projected: true as const } : {}),
  }));
  const r = featureDropTarget({
    lane: name,
    sprints,
    grabDay: sprint(1)?.start ?? START,
    day,
    feature: { lane: featureLane },
  });
  return {
    lane: name,
    day,
    ...(r.highlight ? { zone: r.highlight } : {}),
    headerDay: r.highlight?.from ?? day,
    refused: r.refused !== undefined,
    text: r.refused ?? r.label ?? "",
  };
}
const featureGhost = { ...ghostAt, title: "Checkout rework", feature: true as const };

/** A Feature card two sprints on: the sprint it lands in dashed in blue, "Shift +2 sprints". */
export const FeatureAllowed: Story = {
  args: Allowed.args ?? {},
  render: () => (
    <Board start={before(3)} ghost={featureGhost} view={featureView(sprint(3)?.start ?? START)} />
  ),
};

/** A Feature card over the sprint it came from: red, "Drop the card on another sprint". */
export const FeatureRefused: Story = {
  args: Allowed.args ?? {},
  render: () => (
    <Board
      start={before(1)}
      ghost={featureGhost}
      view={featureView((sprint(1)?.start ?? START) + 2)}
    />
  ),
};

/** A Feature card over a sprint that is not created yet: red, the reason. */
export const FeatureProjected: Story = {
  args: Allowed.args ?? {},
  render: () => {
    const projected = sprintsOf(lane?.name ?? "").findIndex((x) => x.projected);
    const i = projected < 0 ? 3 : projected;
    return (
      <Board start={before(i)} ghost={featureGhost} view={featureView(sprint(i)?.start ?? START)} />
    );
  },
};

/** A Feature card dragged out of its own lane: red, "A card cannot change lane". */
export const FeatureOtherLane: Story = {
  args: Allowed.args ?? {},
  render: () => (
    <Board
      start={before(3)}
      ghost={featureGhost}
      view={featureView(sprint(3)?.start ?? START, "Another team")}
    />
  ),
};

/** The slot of the i-th sprint of a lane. */
const slotOf = (name: string, i: number) => {
  const slot = cadenceSlots(sprintsOf(name)).slots[i];
  return { from: slot?.from ?? START, to: slot?.to ?? START };
};
const groupGhost = { ...ghostAt, left: 60, count: 2 };
const lanesAt = (i: number) =>
  ["Team A", "Team B"].map((name) => ({
    lane: name,
    zone: slotOf(name, i),
    headerDay: sprintsOf(name)[i]?.start ?? START,
  }));

/** Three picked cards dragged (033 FR-010): "+2" on the card, the sprint of each involved lane in blue, once per lane. */
export const GroupAllowed: Story = {
  args: Allowed.args ?? {},
  render: () => (
    <Board
      start={before(2)}
      ghost={groupGhost}
      view={{
        ...base,
        zone: sprintDays(2),
        headerDay: sprint(2)?.start ?? START,
        refused: false,
        text: "Drop: 3 items",
        lanes: lanesAt(2),
      }}
    />
  ),
};

/** One of them cannot go there: every involved lane in red, the label names the item that refuses. */
export const GroupRefused: Story = {
  args: Allowed.args ?? {},
  render: () => (
    <Board
      start={before(2)}
      ghost={groupGhost}
      view={{
        ...base,
        zone: sprintDays(2),
        headerDay: sprint(2)?.start ?? START,
        refused: true,
        text: "#1077: There is no sprint of Team B there.",
        lanes: lanesAt(2),
      }}
    />
  ),
};
