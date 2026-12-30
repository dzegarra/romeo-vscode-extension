import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import type { Day } from "../../../core/planner/dates.ts";
import { cadenceSlots } from "../../../core/planner/slots.ts";
import { featureDropTarget } from "../../../core/planner/drop.ts";
import type { TeamSprint } from "../../../core/planner/release.ts";
import { PlannerBoard } from "../PlannerBoard/PlannerBoard.tsx";
import { fixture, TODAY, START, END } from "../TeamsBoard/teamsFixture.ts";
import {
  DragGhost,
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
  width = 600,
}: {
  view: DropView;
  ghost: DragLayerProps["ghost"];
  /** The first day of the board: later, to bring a late sprint into a narrow window. */
  start?: Day;
  width?: number;
}) {
  return (
    <div style={{ width, overflowX: "hidden", border: "1px solid var(--hairline)" }}>
      <PlannerBoard
        cadences={cadences}
        releaseStart={start}
        releaseEnd={END}
        pxPerWeek={80}
        today={TODAY}
        height={layout.height}
        drop={dropAxis(view)}
        lanes={layout.lanes.map((box) => ({ box, meta: "Lane meta" }))}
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

// Drops that create sprints (040/FR-015), at the planner's 700 px: the look of an allowed drop, other words.
const light = { globals: { theme: "light" } };
const firstProjected = Math.max(
  0,
  sprintsOf(lane?.name ?? "").findIndex((x) => x.projected),
);
const createView = (text: string): DropView => ({
  ...base,
  zone: sprintDays(firstProjected),
  headerDay: sprint(firstProjected)?.start ?? START,
  refused: false,
  text,
});
const create = (text: string, ghost: DragLayerProps["ghost"]): Story => ({
  args: Allowed.args ?? {},
  render: () => (
    <Board width={700} start={before(firstProjected)} ghost={ghost} view={createView(text)} />
  ),
});
const named = (i: number) => sprint(i)?.label ?? "";
const oneText = `Drop to create ${named(firstProjected)}\u2026`;

/** One item over a sprint that does not exist yet. */
export const CreateSprint: Story = create(oneText, ghostAt);
export const CreateSprintLight: Story = { ...CreateSprint, ...light };

/** A Feature card whose items land in two sprints not created yet: both are named. */
export const CreateForFeature: Story = create(
  `Drop to create ${named(firstProjected)} and ${named(firstProjected + 1)}\u2026`,
  featureGhost,
);
export const CreateForFeatureLight: Story = { ...CreateForFeature, ...light };

/** A sprint with no name to suggest. */
export const CreateNoName: Story = create("Drop to create the next sprint\u2026", ghostAt);
export const CreateNoNameLight: Story = { ...CreateNoName, ...light };

/** Picked cards of two lanes: each lane's target sprint in blue, "+2" on the card. */
export const CreateForSeveral: Story = {
  args: Allowed.args ?? {},
  render: () => (
    <Board
      width={700}
      start={before(firstProjected)}
      ghost={groupGhost}
      view={{ ...createView(oneText), lanes: lanesAt(firstProjected) }}
    />
  ),
};
export const CreateForSeveralLight: Story = { ...CreateForSeveral, ...light };

/** Near the panel's right edge the label lines up with the card's right edge, so it is not cut. */
export const CreateNearEdge: Story = {
  args: Allowed.args ?? {},
  render: () => {
    const view = createView(oneText);
    return (
      <div style={{ position: "relative", width: 700, overflow: "hidden" }}>
        <Board width={700} start={before(firstProjected)} ghost={undefined} view={view} />
        <DragGhost ghost={{ ...ghostAt, left: 580, width: 110 }} view={view} />
      </div>
    );
  },
};
export const CreateNearEdgeLight: Story = { ...CreateNearEdge, ...light };
