import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { MoveDialog } from "./MoveDialog.tsx";

const meta = {
  title: "Planner/MoveDialog",
  component: MoveDialog,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ position: "relative", width: 600, height: 420, overflow: "hidden" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof MoveDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

const base = {
  title: "Move #60301 to Sprint 128?",
  dontAsk: false,
} as const;

export const WithSideEffects: Story = {
  args: {
    ...base,
    lines: [
      { label: "#60301", text: "Platform Sprint 127 → Platform Sprint 128", tone: "plain" },
      {
        label: "2 Tasks",
        text: "#68120, #68121 (To Do) move with it · #68119 (In Progress) stays in Sprint 127",
        tone: "plain",
      },
      { label: "capacity", text: "Ana Ruiz in Sprint 128: 4d → 9d of 6d, 3d over", tone: "warn" },
      { label: "order", text: "Its predecessor #60295 (Sprint 126) stays earlier", tone: "ok" },
    ],
  },
};

/** A dependency would be planned in the wrong order. */
export const Conflict: Story = {
  args: {
    ...base,
    lines: [
      { label: "#60301", text: "Platform Sprint 127 → Platform Sprint 128", tone: "plain" },
      {
        label: "order",
        text: "Its successor #60400 (Sprint 125) would be planned earlier than it",
        tone: "error",
      },
    ],
  },
};

/** 033/FR-003: the Feature and the Epic the item joins, their dates old → new. */
export const DatesChanged: Story = {
  args: {
    ...base,
    lines: [
      { label: "#60301", text: "Platform Sprint 127 → Platform Sprint 128", tone: "plain" },
      {
        label: "Feature",
        text: "Checkout · Start date Mar 2 → Mar 16 · Target date Mar 15 → Mar 29",
        tone: "plain",
      },
      {
        label: "Epic",
        text: "Payments · Start date Feb 16 → Mar 2 · Target date Apr 12 → Apr 26",
        tone: "plain",
      },
    ],
  },
};

/** The derived dates already match: said, and nothing is written for them. */
export const DatesUnchanged: Story = {
  args: {
    ...base,
    lines: [
      { label: "#60301", text: "Platform Sprint 127 → Platform Sprint 128", tone: "plain" },
      { label: "Feature", text: "Checkout · dates unchanged (Mar 2 – Mar 29)", tone: "plain" },
      { label: "Epic", text: "Payments · dates unchanged (Feb 16 – Apr 26)", tone: "plain" },
      { label: "started", text: "It is Doing: work may be under way on it.", tone: "warn" },
    ],
  },
};

/** Not a full picture: the dates stay as they are, with the reason. */
export const DatesLeftAlone: Story = {
  args: {
    ...base,
    lines: [
      { label: "#60301", text: "Platform Sprint 127 → Platform Sprint 128", tone: "plain" },
      {
        label: "Feature",
        text: "Checkout · dates left alone: a child could not be read",
        tone: "plain",
      },
      {
        label: "Epic",
        text: "Payments · dates left alone: a child is planned outside the release",
        tone: "plain",
      },
    ],
  },
};

/** 033 FR-007: a PBI dropped on a Feature of another team: the parent swap, the team and the sprint it takes. */
export const ParentAndTeam: Story = {
  args: {
    ...base,
    title: "Move #60301 under Checkout?",
    lines: [
      {
        label: "Parent",
        text: "#60250 Cart rework \u2192 #60180 Checkout",
        tone: "plain",
      },
      { label: "Team", text: "Platform \u2192 Payments", tone: "plain" },
      { label: "Sprint", text: "Platform Sprint 127 \u2192 Payments Sprint 127", tone: "plain" },
      { label: "2 Tasks", text: "#68120, #68121 follow it to Payments", tone: "plain" },
    ],
  },
};

/** 033 FR-010: several picked cards dragged to one day: the lines grouped per item, one "stay" line, the dates once. */
export const SeveralItems: Story = {
  args: {
    ...base,
    title: "Moved 3 items?",
    lines: [
      { label: "#60301", text: "Platform Sprint 127 \u2192 Platform Sprint 128", tone: "plain" },
      {
        label: "#60301 \u00b7 2 Tasks",
        text: "#68120, #68121 (To Do) move with it",
        tone: "plain",
      },
      { label: "#60410", text: "Payments Sprint 127 \u2192 Payments Sprint 128", tone: "plain" },
      {
        label: "#60410 \u00b7 order",
        text: "Its successor #60400 (Sprint 125) would be planned earlier than it",
        tone: "error",
      },
      { label: "stay", text: "#60502 (already in Platform Sprint 128)", tone: "plain" },
      {
        label: "Feature",
        text: "Checkout \u00b7 dates unchanged (Mar 2 \u2013 Mar 29)",
        tone: "plain",
      },
    ],
  },
};

/** 035/FR-015: a PBI given to Bo and moved to his sprint; the new person's capacity in it. */
export const AssignMoves: Story = {
  args: {
    ...base,
    title: "Give #60301 to Bo?",
    lines: [
      { label: "#60301", text: "Ann \u2192 Bo \u00b7 Sprint 6 \u2192 Sprint 7", tone: "plain" },
      { label: "Bo \u00b7 Sprint 7", text: "5/10 \u2192 8/10", tone: "plain" },
    ],
  },
};

/** The item is past its first state: work may be under way. */
export const AssignStarted: Story = {
  args: {
    ...base,
    title: "Give 2 items to Bo?",
    lines: [
      { label: "#60301", text: "Ann \u2192 Bo", tone: "plain" },
      { label: "started", text: "It is Doing: work may be under way on it.", tone: "warn" },
      {
        label: "#60302",
        text: "unassigned \u2192 Bo \u00b7 Sprint 6 \u2192 Sprint 7",
        tone: "plain",
      },
      { label: "Bo \u00b7 Sprint 7", text: "8/10 \u2192 11/10, over", tone: "warn" },
    ],
  },
};

/** The new person has no capacity in the sprint. */
export const AssignNoCapacity: Story = {
  args: {
    ...base,
    title: "Give #60301 to Bo?",
    lines: [
      { label: "#60301", text: "Ann \u2192 Bo \u00b7 Sprint 6 \u2192 Sprint 7", tone: "plain" },
      { label: "Bo \u00b7 Sprint 7", text: "no capacity, 0/0 \u2192 3/0, over", tone: "warn" },
    ],
  },
};

/** Refused: why it cannot be given there. */
export const AssignRefused: Story = {
  args: {
    ...base,
    title: "Give #60301 to Bo?",
    lines: [
      { label: "#60301", text: "Bo has no BE capacity in Sprint 7.", tone: "error" },
      { label: "Bo \u00b7 Sprint 7", text: "Bo has no capacity in Sprint 7", tone: "warn" },
    ],
  },
};
