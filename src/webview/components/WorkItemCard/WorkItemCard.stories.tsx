import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { NEW, SCRUM } from "../../../../design/data.ts";
import readme from "./README.md?raw";
import { componentDocs, inList, width } from "../storyFrames.tsx";
import { COMPLETED, NORMAL, UNKNOWN_STATE, YOUR_MOVE, cardProps } from "./storyCards.ts";
import { WorkItemCard } from "./WorkItemCard.tsx";

const meta = {
  title: "Cards/WorkItemCard",
  component: WorkItemCard,
  args: { ...cardProps(NORMAL), onChangeState: fn(), onOpenDetails: fn() },
  argTypes: { density: { control: "inline-radio", options: ["normal", "compact"] } },
  decorators: [inList, width(300)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof WorkItemCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Normal: Story = {};
/** The next move is the user's: the amber tone, CI failed on their PR. */
export const YourMove: Story = { args: cardProps(YOUR_MOVE) };
export const Completed: Story = { args: cardProps(COMPLETED) };
export const Removed: Story = {
  args: cardProps(COMPLETED, {
    category: "Removed",
    state: "Removed",
    tone: "neutral",
    dashed: true,
    faded: true,
  }),
};
/** A state the process no longer has: a dashed pill; the strip says the links were not read. */
export const UnknownState: Story = {
  args: {
    ...cardProps(UNKNOWN_STATE, { state: "Ready for QA", category: "Unknown" }),
    trackNotKnown: "links not read",
  },
};
/** The first row of the Now queue: the amber double frame. */
export const Current: Story = { args: cardProps(YOUR_MOVE, { current: true }) };
/** What is in the way: a blocking tag, a duplicate, and a predecessor that is not done. */
export const Blockers: Story = {
  args: cardProps(NORMAL, {
    tags: ["Blocked"],
    blockers: [
      { kind: "tag", text: "Tag: Blocked" },
      { kind: "tag", text: "Duplicate of #14 · Closed" },
      { kind: "waits", text: "Waits on #16 · User 2 · Active" },
    ],
  }),
};
/** Somebody else's item: the state is a label, not a button. */
export const OtherPersons: Story = {
  args: cardProps(SCRUM.groups[1]!.cards[0]!, { readOnly: true, assignee: { name: "User 2" } }),
};
export const Priority: Story = { args: cardProps(NORMAL, { priority: "1" }) };
export const PriorityTwo: Story = { args: cardProps(NORMAL, { priority: "2" }) };
/** Two followed teams: the team badge shows. */
export const TwoTeams: Story = {
  args: cardProps(NORMAL, { team: { initials: "PL", name: "Platform Team", colour: 2 } }),
};
export const Unassigned: Story = {
  args: cardProps(NORMAL, { assignee: undefined }),
};
export const NoTasks: Story = {
  args: cardProps({ ...NORMAL, state: NEW }, { tasks: undefined, effort: undefined }),
};
export const HereCurrent: Story = {
  args: cardProps(NORMAL, { here: true, hereKind: "current" }),
};
export const HereWorktree: Story = {
  args: cardProps(NORMAL, { here: true, hereKind: "worktree" }),
};
export const Selected: Story = { args: { selected: true } };
export const Loading: Story = { args: { skeleton: true } };

export const Compact: Story = { args: { density: "compact" } };
export const CompactYourMove: Story = { args: { ...cardProps(YOUR_MOVE), density: "compact" } };
export const CompactUnknownState: Story = {
  args: { ...cardProps(UNKNOWN_STATE), density: "compact" },
};
export const CompactHere: Story = {
  args: { ...cardProps(NORMAL, { here: true, hereKind: "current" }), density: "compact" },
};
export const CompactUnassigned: Story = {
  args: { ...cardProps(NORMAL, { assignee: undefined }), density: "compact" },
};
export const CompactSelected: Story = { args: { density: "compact", selected: true } };
export const CompactLoading: Story = { args: { density: "compact", skeleton: true } };
