import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { CONTEXT_CARD, SCRUM, SCRUM_24, TRACKS, UNKNOWN_CARD } from "../../../../design/data.ts";
import { inList, inTree, withRoomAbove } from "../storyFrames.tsx";
import { WorkItemCard } from "./WorkItemCard.tsx";

const meta = {
  title: "Cards/WorkItemCard",
  component: WorkItemCard,
  decorators: [inList, inTree],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof WorkItemCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithTasks: Story = { args: SCRUM_24 };
export const ContextSelected: Story = {
  args: { ...CONTEXT_CARD, selected: true },
};
/** Keyboard focus: the quick actions and the waiting tooltip (004/FR-019, FR-020). */
export const WaitingFocused: Story = {
  args: { ...CONTEXT_CARD, focused: true },
  decorators: [withRoomAbove(96)],
};
const OPEN_DETAILS = { onOpenDetails: () => undefined };
/** 012: on hover the id is a link to the details panel (underlined, link colour). */
export const IdLinkHovered: Story = {
  args: { ...SCRUM_24, hovered: true, ...OPEN_DETAILS },
};
/** 012: on hover the Open icon is the first quick action. */
export const OpenIconOnHover: Story = {
  args: { ...SCRUM_24, hovered: true, ...OPEN_DETAILS },
  decorators: [withRoomAbove(96)],
};
/** 012: on keyboard focus the quick actions, with the Open icon, show too. */
export const OpenIconOnFocus: Story = {
  args: { ...SCRUM_24, focused: true, ...OPEN_DETAILS },
  decorators: [withRoomAbove(96)],
};
export const Bug: Story = { args: SCRUM.groups[0]!.cards[2]! };
export const UnknownStateHovered: Story = {
  args: { ...UNKNOWN_CARD, hovered: true },
};
export const Compact: Story = { args: { ...SCRUM_24, density: "compact" } };
export const CompactUnfolded: Story = {
  args: { ...SCRUM_24, density: "normal", selected: true },
};
export const CompactBug: Story = {
  args: { ...SCRUM.groups[0]!.cards[2]!, density: "compact" },
};

// ---- Track and working on (010 story 3)
export const WithTrack: Story = { args: { ...SCRUM_24, track: TRACKS[24]! } };
export const WorkingHere: Story = {
  args: { ...SCRUM_24, track: TRACKS[24]!, workingOn: "here" },
};
export const WorkingInWorktree: Story = {
  args: {
    ...SCRUM.groups[0]!.cards[2]!,
    track: TRACKS[33]!,
    workingOn: "worktree",
  },
};
export const FinishYourMove: Story = {
  args: { ...SCRUM.groups[0]!.cards[0]!, track: TRACKS[28]! },
};
export const CompactWithTrack: Story = {
  args: { ...SCRUM_24, track: TRACKS[24]!, density: "compact" },
};
export const CompactWorkingHere: Story = {
  args: {
    ...SCRUM_24,
    track: TRACKS[24]!,
    workingOn: "here",
    density: "compact",
  },
};
