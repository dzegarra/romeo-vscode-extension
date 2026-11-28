import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { T } from "../../../../design/data.ts";
import type { TimelineRow as Row } from "../../../core/timeline/types.ts";
import { DEFAULT_DAY_WIDTH, gridVars } from "../TimelineAxis/grid.ts";
import { TimelineChildRows } from "./TimelineChildRows.tsx";

const meta = {
  title: "Rows/TimelineChildRows",
  component: TimelineChildRows,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "column", gap: 0, padding: 8 },
  },
  decorators: [
    (Story) => (
      <div
        style={{
          ...gridVars(DEFAULT_DAY_WIDTH, 12),
          ["--label-width" as string]: "300px",
        }}
      >
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TimelineChildRows>;
export default meta;
type Story = StoryObj<typeof meta>;

const active = {
  name: "Active",
  category: "InProgress",
  color: "#007acc",
} as const;
const closed = {
  name: "Closed",
  category: "Completed",
  color: "#339933",
} as const;
const todo = { name: "To Do", category: "Proposed", color: "#b2b2b2" } as const;
const task = (id: number, state: typeof active | typeof closed | typeof todo) =>
  ({ kind: "item", id, type: T.Task, state }) as const;

const phases = [
  { from: 1, to: 3, kind: "phase", label: "Draft", phase: "draft" },
  {
    from: 3,
    to: 7,
    kind: "phase",
    label: "Review · 1 of 2 approvals",
    phase: "review",
  },
] as const;

const pr = (id: number, extra: Partial<Row> = {}): Row => ({
  id: `p${id}`,
  kind: "pr",
  label: {
    ref: { kind: "pr", id, prState: "active" },
    linkedRef: task(133, active),
    title: "Let people pick the report columns",
    state: "Build the column picker",
  },
  spans: [...phases],
  marks: [
    { at: 1, kind: "push", count: 1, tooltip: ["First commit · Th 19, 09:12"] },
    {
      at: 3,
      kind: "reviewer",
      count: 1,
      person: "Ana Ruiz",
      tooltip: ["Ana Ruiz", "Added as reviewer"],
    },
    { at: 4.5, kind: "ci", tone: "ok", count: 1, tooltip: ["CI passed"] },
    { at: 5, kind: "comment", count: 3, tooltip: ["3 comments"] },
    {
      at: 6,
      kind: "vote",
      tone: "warn",
      count: 1,
      person: "Ana Ruiz",
      tooltip: ["Ana Ruiz", "Waiting for the author"],
    },
    {
      at: 6.4,
      kind: "vote",
      tone: "ok",
      count: 1,
      person: "Ben Ito",
      tooltip: ["Ben Ito approved"],
    },
    {
      at: 6.8,
      kind: "vote",
      tone: "bad",
      count: 1,
      person: "Cleo Park",
      tooltip: ["Cleo Park rejected"],
    },
  ],
  dimmed: false,
  expandable: false,
  ...extra,
});
const failedCi: Row = pr(45, {
  marks: [
    { at: 1, kind: "push", count: 1, tooltip: ["First commit"] },
    {
      at: 6,
      kind: "ci",
      tone: "bad",
      count: 1,
      tooltip: ["CI failed", "Build · Tests"],
    },
    {
      at: 6.5,
      kind: "conflict",
      tone: "warn",
      count: 1,
      tooltip: ["Merge conflicts"],
    },
  ],
  side: { text: "Needs you · CI failed", tone: "warn" },
});
const merged: Row = pr(41, {
  label: {
    ref: { kind: "pr", id: 41, prState: "merged" },
    linkedRef: task(129, closed),
    title: "Write the CSV rows",
    state: "Write the CSV writer",
  },
  spans: [{ from: 0, to: 1, kind: "phase", label: "task to do", hatched: true }, ...phases],
  marks: [
    {
      at: 7.3,
      kind: "finish",
      tone: "ok",
      count: 1,
      tooltip: ["Merged · Fr 20 14:02"],
    },
  ],
});
const taskNoPr: Row = {
  id: "t131",
  kind: "task",
  label: { ref: task(131, active), title: "Document the export format" },
  spans: [{ from: 3, to: 5.5, kind: "state", label: "Active", colour: "#007acc" }],
  marks: [],
  action: { kind: "createPr", label: "Create pull request", key: "131" },
  dimmed: false,
  expandable: false,
};
const taskDone: Row = {
  id: "t132",
  kind: "task",
  label: { ref: task(132, closed), title: "Review the layout" },
  spans: [{ from: 1, to: 3, kind: "state", label: "Closed", colour: "#339933" }],
  marks: [],
  dimmed: false,
  expandable: false,
};
const taskTodo: Row = {
  ...taskNoPr,
  id: "t134",
  label: { ref: task(134, todo), title: "Write the release note" },
  spans: [{ from: 4, to: 6, kind: "phase", label: "task to do", hatched: true }],
  action: undefined,
};

const base = { density: "normal", dayCount: 12, colour: "#009CCC" } as const;
export const Default: Story = { args: { ...base, rows: [failedCi, taskNoPr] } };
export const EventsAtRest: Story = { args: { ...base, rows: [failedCi] } };
export const EventsOnHover: Story = {
  args: { ...base, eventsAlwaysVisible: true, rows: [pr(44)] },
};
export const Reading: Story = {
  args: {
    ...base,
    rows: [pr(46, { busy: true, marks: [], spans: phases.slice(0, 1) })],
  },
};
export const Failed: Story = {
  args: { ...base, rows: [pr(47, { error: "Request failed", marks: [] })] },
};
export const Merged: Story = { args: { ...base, rows: [merged] } };
export const MergedNotDimmed: Story = {
  args: { ...base, dimMerged: false, rows: [merged] },
};
export const LinkedTask: Story = { args: { ...base, rows: [pr(48), merged] } };
export const TasksWithoutPr: Story = {
  args: { ...base, rows: [taskNoPr, taskTodo, taskDone] },
};
export const Compact: Story = {
  args: {
    ...base,
    density: "compact",
    rows: [
      {
        ...failedCi,
        label: { ...failedCi.label, subtitle: "Build the column picker" },
      },
      merged,
      taskNoPr,
      taskDone,
    ],
  },
};
export const CompactEventsAlwaysVisible: Story = {
  args: {
    ...base,
    density: "compact",
    eventsAlwaysVisible: true,
    rows: [pr(44)],
  },
};

// Another person's rows (015 US2): read-only, whatever the model carries.
const readOnlyPr: Row = {
  ...failedCi,
  id: "iris/p45",
  readOnly: true,
  side: { text: "CI failed", tone: "bad" },
  linkText: "Iris waits",
  linkTone: "need",
  spans: [
    {
      from: 1,
      to: 3,
      kind: "phase",
      label: "Implementing",
      phase: "implementation",
      approximate: true,
    },
    ...phases.slice(1),
  ],
};
const readOnlyTask: Row = { ...taskNoPr, id: "iris/t131", readOnly: true };

/** Read-only: "CI failed" without details, the approximate start, the link text after the bar. */
export const ReadOnly: Story = { args: { ...base, rows: [readOnlyPr, readOnlyTask] } };
/** A task in progress shows no Create pull request, even if the row carried the action. */
export const ReadOnlyTaskNoButton: Story = {
  args: {
    ...base,
    rows: [
      { ...readOnlyTask, action: { kind: "createPr", label: "Create pull request", key: "131" } },
    ],
  },
};
export const ReadOnlyLinkOnly: Story = {
  args: {
    ...base,
    rows: [{ ...readOnlyPr, side: undefined, linkText: "your #124 waits on it", linkTone: "link" }],
  },
};
export const ReadOnlyCompact: Story = {
  args: { ...base, density: "compact", rows: [readOnlyPr, readOnlyTask] },
};
/** The history of an expanded PR of another person is being read. */
export const ReadOnlyReading: Story = {
  args: { ...base, rows: [{ ...readOnlyPr, side: undefined, linkText: undefined, busy: true }] },
};
