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
    members: { unplanned: 2, edited: false, onApply: () => {}, onDiscard: () => {} },
  },
};
export const MembersEdited: Story = {
  args: {
    grouping: "members",
    modeLabel: "Task hours",
    members: { unplanned: 0, edited: true, onApply: () => {}, onDiscard: () => {} },
  },
};
/** Capacity Off: the split is equal, and the view still applies. */
export const MembersCapacityOff: Story = {
  args: {
    grouping: "members",
    members: { unplanned: 0, edited: false, onApply: () => {}, onDiscard: () => {} },
  },
};

/** Shared split out of date (045/FR-014): the marker with Apply…, drawn as a warning in By team and By person. */
export const SharedOutOfDate: Story = {
  args: {
    grouping: "team",
    modeLabel: "Task hours",
    outOfDate: { count: 2, onApply: () => {} },
  },
};
/** Nothing differs: no marker. */
export const SharedUpToDate: Story = {
  args: {
    grouping: "team",
    modeLabel: "Task hours",
    outOfDate: { count: 0, onApply: () => {} },
  },
};
/** Capacity Off: no marker even when a count arrives (II). */
export const SharedOutOfDateOff: Story = {
  args: { grouping: "team", outOfDate: { count: 2, onApply: () => {} } },
};

/** Work assigned to people who take no part in their team sprint (045/FR-019). */
export const AssignedOutside: Story = {
  args: { grouping: "team", modeLabel: "Task hours", assignedOutside: 3 },
};
