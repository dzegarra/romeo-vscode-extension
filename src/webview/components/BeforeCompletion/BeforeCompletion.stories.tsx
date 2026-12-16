import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { COMMITTED } from "../../../../design/data.ts";
import { componentDocs, width } from "../storyFrames.tsx";
import { BeforeCompletion } from "./BeforeCompletion.tsx";

const meta = {
  title: "Details/BeforeCompletion",
  component: BeforeCompletion,
  decorators: [width(320)],
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack" },
  },
} satisfies Meta<typeof BeforeCompletion>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Nothing stands in the way: a green check. */
export const NothingInTheWay: Story = { args: { items: [] } };
/** An open predecessor with its assignee, and a required field that is empty. */
export const PredecessorAndRequiredField: Story = {
  args: {
    items: [
      {
        kind: "predecessor",
        id: 28,
        title: "Store cards securely",
        assignee: "User 2",
        state: COMMITTED,
      },
      { kind: "requiredField", name: "Acceptance Criteria" },
    ],
  },
};
/** A predecessor nobody is assigned to: no avatar. */
export const PredecessorUnassigned: Story = {
  args: {
    items: [
      {
        kind: "predecessor",
        id: 28,
        title: "Store cards securely",
        state: COMMITTED,
      },
    ],
  },
};
/** A listed field and a listed tag, after the open predecessors. */
export const ListedFieldAndTag: Story = {
  args: {
    items: [
      {
        kind: "predecessor",
        id: 28,
        title: "Store cards securely",
        assignee: "You",
      },
      { kind: "listedField", name: "Due Date" },
      { kind: "listedTag", name: "reviewed" },
    ],
  },
};
export const LongTitle: Story = {
  args: {
    items: [
      {
        kind: "predecessor",
        id: 128,
        title:
          "Store cards securely with regional providers and wallet integration on every platform",
        assignee: "User 2",
        state: COMMITTED,
      },
    ],
  },
};
/** 025: team rule alerts come first, a red "!" ring each, before the predecessors. */
export const AlertsFirst: Story = {
  args: {
    items: [
      { kind: "alert", message: "Has no tasks" },
      { kind: "alert", message: "Tasks are open but the item is Done" },
      {
        kind: "predecessor",
        id: 28,
        title: "Store cards securely",
        assignee: "User 2",
        state: COMMITTED,
      },
      { kind: "requiredField", name: "Acceptance Criteria" },
    ],
  },
};
/** One alert alone. */
export const OneAlert: Story = { args: { items: [{ kind: "alert", message: "Has no tasks" }] } };

const SNOOZED = [
  {
    kind: "snoozedAlert",
    message: "PR 123 of task 72 is not linked to this work item",
    until: "until 15:30",
  },
  { kind: "snoozedAlert", message: '"Story Points" is empty', until: "until Thu 18 Dec" },
] as const;
const MIXED = [
  { kind: "alert", message: "Has no tasks" },
  {
    kind: "predecessor",
    id: 28,
    title: "Store cards securely",
    assignee: "User 2",
    state: COMMITTED,
  },
  { kind: "requiredField", name: "Acceptance Criteria" },
  ...SNOOZED,
] as const;

/** 054: snoozed alerts come last, muted; the count leaves them out (3). */
export const SnoozedMixed: Story = {
  args: { items: [...MIXED] },
  decorators: [width(300)],
};
export const SnoozedMixedWide: Story = {
  args: { items: [...MIXED] },
  decorators: [width(700)],
};
/** 054: only snoozed alerts left: no count, no "Nothing in the way". */
export const SnoozedOnly: Story = {
  args: { items: [...SNOOZED] },
  decorators: [width(300)],
};
export const SnoozedOnlyWide: Story = {
  args: { items: [...SNOOZED] },
  decorators: [width(700)],
};
