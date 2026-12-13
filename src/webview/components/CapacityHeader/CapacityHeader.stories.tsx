import type { Meta, StoryObj } from "@storybook/react-vite";
import { T } from "../../../../design/data.ts";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { CapacityHeader } from "./CapacityHeader.tsx";

const PEOPLE = ["Ana Ruiz", "Ben Okoye", "Carla Mena", "Dev Patel", "Eli Cohen"].map((name, i) => ({
  id: `p${String(i)}`,
  name,
  uniqueName: `${name.split(" ")[0]?.toLowerCase() ?? ""}@example.com`,
}));
/** The people filter: the first `hidden` people are left out. */
const filter = (hidden: number) => ({
  count: PEOPLE.length - hidden,
  teams: [],
  people: PEOPLE.map((p, i) => ({ ...p, chosen: i >= hidden })),
});

const meta = {
  title: "Layout/CapacityHeader",
  component: CapacityHeader,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ width: 740 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof CapacityHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ByTeamTaskHours: Story = {
  args: { grouping: "team", modeLabel: "Task hours" },
};
export const ByTeamWithoutSkill: Story = {
  args: {
    grouping: "team",
    modeLabel: `${T.Pbi.name} estimates`,
    withoutSkill: 4,
    unmatchedRules: 1,
  },
};
export const ByPersonUnassigned: Story = {
  args: { grouping: "person", modeLabel: `${T.Pbi.name} estimates`, unassigned: 5 },
};
export const NoVelocity: Story = {
  args: {
    grouping: "team",
    modeLabel: `${T.Pbi.name} estimates`,
    noVelocity: ["Team B"],
  },
};
const how = "days off counted";
const guide = { onGuide: () => undefined };
const PBI = `${T.Pbi.name} estimates`;
/** The summary line (047/FR-009), one story per mode, conversion and activity rule. */
export const SummaryTaskHoursTotal: Story = {
  args: {
    grouping: "team",
    modeLabel: "Task hours",
    summary: `Task hours · ${how} · activity hours are a guide`,
    ...guide,
  },
};
export const SummaryTaskHoursPerActivity: Story = {
  args: {
    grouping: "team",
    modeLabel: "Task hours",
    summary: `Task hours · ${how} · each activity's hours are its limit`,
    ...guide,
  },
};
export const SummaryVelocityTotal: Story = {
  args: {
    grouping: "team",
    modeLabel: PBI,
    summary: `${PBI} · velocity share (last 3 sprints) · ${how} · activity hours are a guide`,
    ...guide,
  },
};
export const SummaryVelocityPerActivity: Story = {
  args: {
    grouping: "team",
    modeLabel: PBI,
    summary: `${PBI} · velocity share (last 3 sprints) · ${how} · each activity's hours are its limit`,
    ...guide,
  },
};
export const SummaryRatioTotal: Story = {
  args: {
    grouping: "team",
    modeLabel: PBI,
    summary: `${PBI} · fixed ratio (8 h = 1 unit at 70 %) · ${how} · activity hours are a guide`,
    ...guide,
  },
};
export const SummaryRatioPerActivity: Story = {
  args: {
    grouping: "team",
    modeLabel: PBI,
    summary: `${PBI} · fixed ratio (8 h = 1 unit at 70 %) · ${how} · each activity's hours are its limit`,
    ...guide,
  },
};
export const Off: Story = { args: { grouping: "team" } };

/** The plan is locked: "Edit plan". */
export const Locked: Story = {
  args: { grouping: "team", modeLabel: "Task hours", lock: { locked: true } },
};
/** Editing (assign and estimate write): the amber button with the minutes left. */
export const Editing: Story = {
  args: { grouping: "team", modeLabel: "Task hours", lock: { locked: false, minutesLeft: 9 } },
};

/** The people filter with everyone shown (the count is the people shown). */
export const PeopleFilter: Story = {
  args: {
    grouping: "team",
    modeLabel: "Task hours",
    people: filter(0),
    onRefresh: () => undefined,
  },
};
/** Two people left out: the picker is open, "Show everyone" is on. */
export const PeopleFilterOpen: Story = {
  args: {
    grouping: "person",
    modeLabel: "Task hours",
    people: filter(2),
    peopleOpen: true,
    onRefresh: () => undefined,
  },
  decorators: [
    (Story) => (
      <div style={{ minHeight: 420 }}>
        <Story />
      </div>
    ),
  ],
};
/** A load (the plan or the capacity) is running: Refresh turns. */
export const RefreshLoading: Story = {
  args: {
    grouping: "team",
    modeLabel: "Task hours",
    people: filter(1),
    loading: true,
    onRefresh: () => undefined,
  },
};
/** Everything is the latest: "Up to date" next to Refresh. */
export const UpToDate: Story = {
  args: {
    grouping: "team",
    modeLabel: "Task hours",
    people: filter(1),
    upToDate: true,
    onRefresh: () => undefined,
  },
};

/** Members capacity (045): the unplanned-days count, Discard edits once there are edits, and Apply… */
export const MembersUnplanned: Story = {
  args: {
    grouping: "members",
    modeLabel: "Task hours",
    members: { unplanned: 2, edited: false, changes: 0, onApply: () => {}, onDiscard: () => {} },
  },
};
export const MembersEdited: Story = {
  args: {
    grouping: "members",
    modeLabel: "Task hours",
    members: { unplanned: 0, edited: true, changes: 12, onApply: () => {}, onDiscard: () => {} },
  },
};
/** Capacity Off: the split is equal, and the view still applies. */
export const MembersCapacityOff: Story = {
  args: {
    grouping: "members",
    members: { unplanned: 0, edited: false, changes: 0, onApply: () => {}, onDiscard: () => {} },
  },
};

/** Edits wait to be applied (045): the marker with Apply…, in By team and By person. */
export const UnappliedEdits: Story = {
  args: { grouping: "team", modeLabel: "Task hours", pendingApply: { onApply: () => {} } },
};
/** Capacity Off: no marker (II). */
export const UnappliedEditsOff: Story = {
  args: { grouping: "team", pendingApply: { onApply: () => {} } },
};
/** Members capacity: people with unplanned days, items assigned outside, Apply… (045/FR-019, FR-020). */
export const MembersWarnings: Story = {
  args: {
    grouping: "members",
    modeLabel: "Task hours",
    assignedOutside: 3,
    members: { unplanned: 2, edited: true, changes: 12, onApply: () => {}, onDiscard: () => {} },
  },
};

/** Work assigned to people who take no part in their team sprint (045/FR-019). */
export const AssignedOutside: Story = {
  args: { grouping: "team", modeLabel: "Task hours", assignedOutside: 3 },
};
