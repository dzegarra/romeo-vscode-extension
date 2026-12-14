import type { Meta, StoryObj } from "@storybook/react-vite";
import type {
  CapacityBreakdown,
  ActivityBreakdown,
} from "../../../core/planner/people/breakdown.ts";
import type { LoadMeterModel } from "../LoadMeter/LoadMeter.tsx";
import type { CapacityUnits } from "../../../core/planner/people/units.ts";
import { PopoverCard } from "../Popover/Popover.tsx";
import { componentDocs } from "../storyFrames.tsx";
import readme from "./README.md?raw";
import { CapacityBreakdownCard } from "./CapacityBreakdownCard.tsx";

const ACTIVITIES = ["Development", "Deployment", "Design", "Testing"];

const base: CapacityBreakdown = {
  person: "You",
  team: "Team Atlas",
  sprint: "Project\\Sprint 13",
  rule: "total",
  overIn: [],
  activities: [],
  work: { done: 0, inProgress: 0, notStarted: 0, notEstimated: 0 },
};

const dev = (days: number, perDay = 6) => ({
  activity: "Development",
  perDay,
  hours: perDay * days,
});

const DAYS: CapacityUnits = {
  time: { short: "d", long: "days", step: 0.1 },
  estimate: { short: "units", plural: "units" },
  dailyTarget: 1,
};
const POINTS: CapacityUnits = {
  ...DAYS,
  estimate: { short: "pts", plural: "story points" },
};

const meta = {
  title: "Overlays/CapacityBreakdownCard",
  component: CapacityBreakdownCard,
  args: {
    breakdown: base,
    meter: { planned: 0, capacity: 0 } satisfies LoadMeterModel,
    mode: "taskHours",
    sprintName: "Sprint 13",
    when: "starts Jan 25",
    activities: ACTIVITIES,
  },
  decorators: [
    (Story) => (
      <PopoverCard width={300}>
        <Story />
      </PopoverCard>
    ),
  ],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 16 },
  },
} satisfies Meta<typeof CapacityBreakdownCard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The current sprint: counted from today; your day off is hatched on the meter. */
export const TaskHoursCurrentSprint: Story = {
  args: {
    meter: { planned: 22, done: 6, inProgress: 10, capacity: 32, sprintCapacity: 40, unit: "h" },
    sprintName: "Sprint 12",
    when: "6 of 10 days left",
    breakdown: {
      ...base,
      days: { sprint: 6, teamOff: 1, ownOff: 1, worked: 4, fromToday: 20_000 },
      activities: [dev(4), { activity: "Testing", perDay: 2, hours: 8 }],
      total: 32,
      full: 40,
      work: { done: 6, inProgress: 10, notStarted: 12, notEstimated: 0 },
    },
  },
};

export const EstimatesVelocityShare: Story = {
  args: {
    meter: { planned: 5, inProgress: 2, capacity: 7.5, sprintCapacity: 9.4, unit: "" },
    mode: "pbiEstimates",
    velocitySprints: 3,
    breakdown: {
      ...base,
      days: { sprint: 10, teamOff: 0, ownOff: 2, worked: 8 },
      activities: [dev(8, 5), { activity: "Testing", perDay: 1, hours: 8 }],
      total: 48,
      full: 60,
      units: { kind: "velocity", velocity: 30, teamHours: 192, value: 7.5, exact: 7.5 },
      work: { done: 0, inProgress: 2, notStarted: 3, notEstimated: 0 },
    },
  },
};

/** Days as the time unit (048): "d" and "days" where hours were; the same sum. */
export const TaskHoursInDays: Story = {
  args: {
    units: DAYS,
    meter: { planned: 3, done: 1, inProgress: 1.5, capacity: 4, sprintCapacity: 5, unit: "d" },
    sprintName: "Sprint 12",
    when: "6 of 10 days left",
    breakdown: {
      ...base,
      days: { sprint: 6, teamOff: 1, ownOff: 1, worked: 4, fromToday: 20_000 },
      activities: [dev(4, 0.8), { activity: "Testing", perDay: 0.2, hours: 0.8 }],
      total: 4,
      full: 5,
      work: { done: 1, inProgress: 1.5, notStarted: 0.5, notEstimated: 0 },
    },
  },
};

/** Days and a named estimate unit: no hours-per-day step (a working day is 1), "3.5 d × 1 pts × 70 % = 2.5 story points". */
export const EstimatesFixedRatioInDays: Story = {
  args: {
    units: POINTS,
    meter: { planned: 1, done: 1, inProgress: 0.5, capacity: 2.5, unit: "pts" },
    mode: "pbiEstimates",
    breakdown: {
      ...base,
      days: { sprint: 5, teamOff: 0, ownOff: 1.5, worked: 3.5 },
      activities: [dev(3.5, 1)],
      total: 3.5,
      full: 5,
      units: {
        kind: "ratio",
        hoursPerDay: 1,
        days: 3.5,
        unitsPerDay: 1,
        percent: 70,
        value: 2.5,
        exact: 2.45,
      },
      work: { done: 1, inProgress: 0.5, notStarted: 0.5, notEstimated: 0 },
    },
  },
};

/** A named estimate unit with the velocity share: "story points" in sentences, "pts" next to numbers. */
export const EstimatesVelocityNamedUnit: Story = {
  args: {
    units: POINTS,
    meter: { planned: 5, inProgress: 2, capacity: 7.5, sprintCapacity: 9.4, unit: "pts" },
    mode: "pbiEstimates",
    velocitySprints: 3,
    breakdown: {
      ...base,
      days: { sprint: 10, teamOff: 0, ownOff: 2, worked: 8 },
      activities: [dev(8, 5), { activity: "Testing", perDay: 1, hours: 8 }],
      total: 48,
      full: 60,
      units: { kind: "velocity", velocity: 30, teamHours: 192, value: 7.5, exact: 7.5 },
      work: { done: 0, inProgress: 2, notStarted: 3, notEstimated: 0 },
    },
  },
};

/** Exact steps; rounded once, on the last line. */
export const EstimatesFixedRatio: Story = {
  args: {
    meter: { planned: 2, done: 2, inProgress: 1, capacity: 5.3, unit: "" },
    mode: "pbiEstimates",
    breakdown: {
      ...base,
      days: { sprint: 10, teamOff: 0, ownOff: 0, worked: 10 },
      activities: [dev(10)],
      total: 60,
      full: 60,
      units: {
        kind: "ratio",
        hoursPerDay: 8,
        days: 7.5,
        unitsPerDay: 1,
        percent: 70,
        value: 5.3,
        exact: 5.25,
      },
      work: { done: 2, inProgress: 1, notStarted: 1, notEstimated: 0 },
    },
  },
};

export const OverTotal: Story = {
  args: {
    meter: { planned: 78, inProgress: 8, capacity: 72, unit: "h" },
    breakdown: {
      ...base,
      days: { sprint: 10, teamOff: 1, ownOff: 0, worked: 9 },
      activities: [dev(9), { activity: "Testing", perDay: 2, hours: 18 }],
      total: 72,
      full: 72,
      work: { done: 0, inProgress: 8, notStarted: 70, notEstimated: 0 },
    },
  },
};

/** Fits the total, over in one activity; the hours without an activity say "Unassigned". */
export const OverPerActivity: Story = {
  args: {
    meter: { planned: 70, inProgress: 10, capacity: 81, unit: "h", over: true },
    breakdown: {
      ...base,
      rule: "perActivity",
      overIn: ["Testing"],
      days: { sprint: 10, teamOff: 1, ownOff: 0, worked: 9 },
      activities: [
        dev(9),
        { activity: "Testing", perDay: 2, hours: 18 },
        { activity: "", perDay: 1, hours: 9 },
      ],
      total: 81,
      full: 81,
      work: { done: 0, inProgress: 10, notStarted: 60, notEstimated: 0 },
    },
  },
};

export const NoCapacityEntered: Story = {
  args: {
    meter: { planned: 14, inProgress: 4, capacity: 0, unit: "h" },
    breakdown: { ...base, work: { done: 0, inProgress: 4, notStarted: 10, notEstimated: 0 } },
  },
};

export const NoVelocity: Story = {
  args: {
    meter: { planned: 3, inProgress: 1, capacity: 0, unit: "" },
    mode: "pbiEstimates",
    sprintName: "Sprint 7",
    breakdown: {
      ...base,
      team: "Team Borealis",
      days: { sprint: 10, teamOff: 0, ownOff: 2, worked: 8 },
      activities: [dev(8, 5)],
      total: 40,
      full: 50,
      units: { kind: "none", reason: "noVelocity" },
      work: { done: 0, inProgress: 1, notStarted: 2, notEstimated: 0 },
    },
  },
};

/** Capacity is not read: the work only. */
export const PastSprint: Story = {
  args: {
    meter: { planned: 2, done: 22, capacity: 0, unit: "h", past: true },
    sprintName: "Sprint 11",
    when: "ended Jan 8",
    breakdown: {
      ...base,
      past: true,
      work: { done: 22, inProgress: 0, notStarted: 2, notEstimated: 0 },
    },
  },
};

/** Velocity but no hours entered for the team. */
export const NoTeamHours: Story = {
  args: {
    mode: "pbiEstimates",
    meter: { planned: 3, inProgress: 1, capacity: 0, unit: "" },
    breakdown: {
      ...base,
      days: { sprint: 10, teamOff: 0, ownOff: 0, worked: 10 },
      activities: [dev(10, 5)],
      total: 50,
      full: 50,
      units: { kind: "none", reason: "noTeamHours" },
      work: { done: 0, inProgress: 1, notStarted: 2, notEstimated: 0 },
    },
  },
};

/** Items without an estimate: their own line. */
export const NotEstimated: Story = {
  args: {
    meter: { planned: 4, done: 2, inProgress: 4, capacity: 32, unit: "h" },
    breakdown: {
      ...base,
      days: { sprint: 10, teamOff: 0, ownOff: 0, worked: 4 },
      activities: [dev(4, 8)],
      total: 32,
      full: 32,
      work: { done: 2, inProgress: 4, notStarted: 0, notEstimated: 3 },
    },
  },
};

const activity: ActivityBreakdown = {
  activity: "Development",
  team: "Team Atlas",
  sprint: "Project\\Sprint 12",
  rule: "perActivity",
  people: [
    { person: "You", activityHours: 24, totalHours: 32 },
    { person: "User 2", activityHours: 30, totalHours: 36 },
    { person: "User 3", activityHours: 12, totalHours: 40 },
  ],
  hours: 66,
  activityHours: 66,
  peopleHours: 108,
  work: { done: 0, inProgress: 18, notStarted: 50, notEstimated: 0 },
};

/** The activity bar under the per-activity rule: the activity's hours (left) are the bright column. */
export const ActivityBarPerActivity: Story = {
  args: {
    sprintName: "Sprint 12",
    activity,
    meter: { planned: 68, inProgress: 18, capacity: 66, unit: "h" },
  },
};

/** The total rule: the bar counts their total hours (right, bright) and is a guide, never red. */
export const ActivityBarEstimatesTotal: Story = {
  args: {
    mode: "pbiEstimates",
    sprintName: "Sprint 13",
    velocitySprints: 3,
    activity: {
      ...activity,
      activity: "Testing",
      rule: "total",
      people: [
        { person: "You", activityHours: 8, totalHours: 48 },
        { person: "User 2", activityHours: 16, totalHours: 40 },
      ],
      hours: 88,
      activityHours: 24,
      peopleHours: 88,
      units: 13.8,
      unitSteps: { kind: "velocity", velocity: 30, teamHours: 192, value: 13.8, exact: 13.75 },
      work: { done: 2, inProgress: 3, notStarted: 4, notEstimated: 0 },
    },
    meter: { planned: 7, done: 2, inProgress: 3, capacity: 13.8, neverOver: true, unit: "" },
  },
};

/** Two team sprints under one piece, each shared by working days. */
export const PieceTwoSprints: Story = {
  args: {
    sprintName: "",
    when: "Piece: Jan 18 – Jan 22 · 5 working days",
    meter: { planned: 30.4, inProgress: 13.8, capacity: 39.6, unit: "h" },
    piece: {
      person: "You",
      parts: [
        {
          sprint: "Sprint 12",
          team: "Team Atlas",
          days: 3,
          sprintDays: 10,
          share: 0.3,
          capacity: 9.6,
          done: 0,
          inProgress: 3.4,
          notStarted: 5,
        },
        {
          sprint: "QE Sprint 4",
          team: "Quality Engineering",
          days: 5,
          sprintDays: 5,
          share: 1,
          capacity: 30,
          done: 0,
          inProgress: 10.4,
          notStarted: 11.6,
        },
      ],
    },
  },
};

/** A team sprint without capacity adds work only. */
export const PieceWithoutCapacity: Story = {
  args: {
    sprintName: "",
    when: "Piece: Jan 25 – Jan 29 · 5 working days",
    meter: { planned: 18, inProgress: 6, capacity: 16, unit: "h" },
    piece: {
      person: "You",
      parts: [
        {
          sprint: "Sprint 13",
          team: "Team Atlas",
          days: 5,
          sprintDays: 10,
          share: 0.5,
          capacity: 16,
          done: 0,
          inProgress: 4,
          notStarted: 8,
        },
        {
          sprint: "Sprint 7",
          team: "Team Borealis",
          days: 5,
          sprintDays: 10,
          share: 0.5,
          done: 0,
          inProgress: 2,
          notStarted: 4,
        },
      ],
    },
  },
};
