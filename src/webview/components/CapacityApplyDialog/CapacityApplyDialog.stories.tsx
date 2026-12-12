import type { Meta, StoryObj } from "@storybook/react-vite";
import type { CapacityDiff } from "../../../core/planner/people/memberEdits.ts";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { CapacityApplyDialog, type CapacityApplyLabels } from "./CapacityApplyDialog.tsx";

const TEAMS: Record<string, string> = {
  a: "Team A",
  b: "Platform Engineering and Reliability Team",
  c: "Team C",
};
const SPRINTS: Record<string, [string, string]> = {
  "a/42": ["Sprint 42", "Dec 7 – 18"],
  "a/44": ["Sprint 44", "Jan 4 – 15"],
  "b/13": ["Iteration 13 · Hardening and release candidate stabilisation", "Nov 30 – Dec 18"],
  "b/14": ["Iteration 14", "Dec 21 – Jan 8"],
  "c/9": ["Sprint 9", "Dec 28 – Jan 15"],
};
const PEOPLE: Record<string, string> = { u1: "You", u2: "User 2", u3: "User 3" };
const labels: CapacityApplyLabels = {
  team: (t) => TEAMS[t] ?? t,
  sprint: (t, sp) => SPRINTS[`${t}/${sp}`]?.[0] ?? sp,
  dates: (t, sp) => SPRINTS[`${t}/${sp}`]?.[1],
  person: (p) => PEOPLE[p] ?? p,
  activity: (k) => k,
  activities: [
    { key: "Development", label: "Development", colour: 0 },
    { key: "Testing", label: "Testing", colour: 1 },
  ],
};

const diff = (
  teamId: string,
  sprintId: string,
  personId: string,
  oldA: Record<string, number>,
  newA: Record<string, number>,
  extra: Partial<CapacityDiff> = {},
): CapacityDiff => ({
  teamId,
  sprintId,
  personId,
  old: { activities: oldA, daysOff: [] },
  new: { activities: newA, daysOff: [] },
  ...extra,
});

const DIFFS: CapacityDiff[] = [
  diff("a", "42", "u1", { Development: 5 }, { Development: 6 }),
  diff("a", "44", "u2", { Development: 3, "": 1, Testing: 1 }, { Development: 1.5, "": 0.5 }),
  diff("a", "44", "u3", { Development: 2, Testing: 1 }, { Testing: 1.5 }),
  diff("b", "13", "u1", { Development: 3 }, { Development: 2 }),
  {
    ...diff("b", "13", "u2", { Development: 1 }, { Development: 1.5, Testing: 2 }),
    new: {
      activities: { Development: 1.5, Testing: 2 },
      daysOff: [{ start: "2026-12-15", end: "2026-12-15" }],
    },
  },
  {
    ...diff("b", "14", "u3", {}, { Development: 1.3 }),
    new: {
      activities: { Development: 1.3 },
      daysOff: [{ start: "2026-12-24", end: "2027-01-01" }],
    },
  },
  {
    ...diff("c", "9", "u2", { Development: 1 }, { Development: 0.7 }),
    old: { activities: { Development: 1 }, daysOff: [{ start: "2027-01-14", end: "2027-01-14" }] },
  },
];
const LEFT = [
  diff("b", "16", "u1", {}, {}, { leftOut: "noDates" }),
  diff("a", "46", "u1", {}, {}, { leftOut: "projected" }),
  diff("c", "10", "u2", {}, {}, { leftOut: "forbidden" }),
];
const BEYOND = [{ personId: "u2", teamId: "b", range: { start: "2027-02-01", end: "2027-02-05" } }];

const meta = {
  title: "Planner/CapacityApplyDialog",
  component: CapacityApplyDialog,
  args: { labels },
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "row", padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ position: "relative", width: 520, height: 700, overflow: "hidden" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof CapacityApplyDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Reading: Story = { args: { state: { kind: "reading", done: 5, total: 12 } } };
export const Preview: Story = {
  args: { state: { kind: "preview", diffs: DIFFS, leftOut: [], upToDate: 3 } },
};
/** The non-blocking note of days over or under the target: Apply stays enabled. */
export const TargetNote: Story = {
  args: {
    state: { kind: "preview", diffs: DIFFS.slice(0, 4), leftOut: [], upToDate: 0 },
    targetNotes: [
      { personId: "u1", teamId: "a", sprintId: "42", days: 2, kind: "over" },
      { personId: "u2", teamId: "a", sprintId: "44", days: 1, kind: "under" },
    ],
  },
};
export const UpToDate: Story = {
  args: { state: { kind: "preview", diffs: [], leftOut: [], upToDate: 12 } },
};
/** Capacity Off (equal split), and what cannot be written: dates, projected, permission, days off beyond. */
export const LeftOut: Story = {
  args: {
    state: {
      kind: "preview",
      diffs: DIFFS.slice(2, 3),
      leftOut: LEFT,
      upToDate: 0,
      daysOffBeyond: BEYOND,
    },
  },
};
/** Several people, long team and sprint names, days off, removed and not set; only the first person is open. */
export const Grouped: Story = {
  args: {
    state: { kind: "preview", diffs: DIFFS, leftOut: LEFT, upToDate: 3 },
    targetNotes: [{ personId: "u2", teamId: "b", sprintId: "13", days: 2, kind: "over" }],
  },
};
/** A clean Apply: "All set", Close counts down 3, 2, 1 and the dialog closes. */
export const AllSet: Story = { args: { state: { kind: "saved", count: 21 } } };
export const Writing: Story = {
  args: {
    state: {
      kind: "writing",
      done: 3,
      total: 5,
      lines: [
        { label: "Team A · Sprint 42 · You", done: true },
        { label: "Team A · Sprint 44 · User 2", done: true },
        { label: "Team B · Iteration 13 · You, User 2", done: true },
        { label: "Team B · Iteration 14 · User 3", done: false },
        { label: "Team C · Sprint 9 · User 2", done: false },
      ],
    },
  },
};
export const Result: Story = {
  args: {
    state: {
      kind: "result",
      written: DIFFS.slice(0, 4),
      conflicts: [DIFFS[4]!],
      failed: [{ diff: DIFFS[5]!, message: "Azure DevOps answered 500" }],
      forbidden: [LEFT[2]!],
    },
  },
};
export const ResultAllWritten: Story = {
  args: { state: { kind: "result", written: DIFFS, conflicts: [], failed: [], forbidden: [] } },
};
export const ErrorReading: Story = {
  args: {
    state: {
      kind: "error",
      message: "Team B · Iteration 14: Azure DevOps answered 503. Nothing was written.",
    },
  },
};
