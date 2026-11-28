import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs, width } from "../storyFrames.tsx";
import type { StateOption } from "../../detailsProtocol.ts";
import { StateBar } from "./StateBar.tsx";
import f from "./StateBarStories.module.css";

const meta = {
  title: "Details/StateBar",
  component: StateBar,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 12, padding: 8 },
  },
} satisfies Meta<typeof StateBar>;
export default meta;
type Story = StoryObj<typeof meta>;

const st = (
  name: string,
  category: string,
  color: string | undefined,
  current: string,
  confirm = false,
): StateOption => ({
  name,
  category,
  ...(color ? { color } : {}),
  current: name === current,
  confirm,
  tooltip: name === current ? `#24 is in ${name}` : `Move #24 from ${current} to ${name}`,
});

const AGILE = (current: string, extra: StateOption[] = []) => [
  st("New", "Proposed", "#b2b2b2", current),
  st("Active", "InProgress", "#007acc", current),
  st("Resolved", "Resolved", "#ff9d00", current),
  st("Closed", "Completed", "#339933", current, true),
  ...extra,
];
const SCRUM = (current: string, extra: StateOption[] = []) => [
  st("New", "Proposed", "#b2b2b2", current),
  st("Approved", "Proposed", "#b2b2b2", current),
  st("Committed", "InProgress", "#007acc", current),
  st("Done", "Completed", "#339933", current, true),
  ...extra,
];

export const AgileCurrent: Story = {
  decorators: [width(520)],
  args: { states: AGILE("Active") },
};
export const ScrumCurrentInTheMiddle: Story = {
  decorators: [width(520)],
  args: { states: SCRUM("Committed") },
};
export const HoverTooltip: Story = {
  decorators: [
    width(520),
    (Story) => (
      <div className={f.roomBelow}>
        <Story />
      </div>
    ),
  ],
  parameters: { boardsUI: { layout: "column", gap: 12, padding: 8 } },
  args: { states: SCRUM("Committed"), hovered: "Done" },
};
export const UnknownState: Story = {
  decorators: [width(520)],
  args: {
    states: [
      st("New", "Proposed", "#b2b2b2", "Triage"),
      { ...st("Triage", "", undefined, "Triage"), tooltip: "#24 is in Triage" },
      st("Committed", "InProgress", "#007acc", "Triage"),
      st("Done", "Completed", "#339933", "Triage", true),
    ],
  },
};
export const Removed: Story = {
  decorators: [width(520)],
  args: {
    states: SCRUM("Removed", [st("Removed", "Removed", "#ffffff", "Removed", true)]),
  },
};
export const Narrow640: Story = {
  decorators: [width(576)],
  args: {
    states: [
      st("New", "Proposed", "#b2b2b2", "In Review"),
      st("Ready for Development", "Proposed", "#b2b2b2", "In Review"),
      st("In Development", "InProgress", "#007acc", "In Review"),
      st("In Review", "InProgress", "#8a2be2", "In Review"),
      st("Ready for Release", "Resolved", "#ff9d00", "In Review"),
      st("Released", "Completed", "#339933", "In Review", true),
      st("Removed", "Removed", "#ffffff", "In Review", true),
    ],
  },
};
export const Wide1100: Story = {
  decorators: [width(1036)],
  args: {
    states: AGILE("Active", [st("Removed", "Removed", "#ffffff", "Active", true)]),
  },
};
export const Confirming: Story = {
  decorators: [width(520)],
  args: { id: 24, states: SCRUM("Committed"), confirming: "Done" },
};
export const Writing: Story = {
  decorators: [width(520)],
  args: { id: 24, states: SCRUM("Committed"), writing: "Done" },
};
export const Refused: Story = {
  decorators: [width(520)],
  args: {
    id: 24,
    states: SCRUM("Committed"),
    refused: "Rule Error for field Due Date. Error code: Required, InvalidEmpty.",
    refusedTo: "Done",
  },
};
export const Conflict: Story = {
  decorators: [width(520)],
  args: { id: 24, states: SCRUM("Committed"), conflict: true },
};
export const RefusedNarrow: Story = {
  decorators: [width(280)],
  args: {
    id: 24,
    states: SCRUM("Committed"),
    refused: "Rule Error for field Due Date. Error code: Required, InvalidEmpty.",
    refusedTo: "Done",
  },
};
export const WritingNarrow: Story = {
  decorators: [width(280)],
  args: { id: 24, states: SCRUM("Committed"), writing: "Done" },
};
export const ConflictNarrow: Story = {
  decorators: [width(280)],
  args: { id: 24, states: SCRUM("Committed"), conflict: true },
};
export const ConfirmingNarrow: Story = {
  decorators: [width(280)],
  args: { id: 24, states: SCRUM("Committed"), confirming: "Done" },
};
