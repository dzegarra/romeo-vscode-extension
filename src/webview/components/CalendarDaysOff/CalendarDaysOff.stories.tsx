import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import type { CalendarDifference } from "../../../core/calendar/compare.ts";
import { buildSharedModel } from "../../planner/sharedBoard.ts";
import {
  SHARED_ACTIVITIES,
  SHARED_DATA,
  SHARED_NAMES,
  SHARED_RELEASE_END,
  SHARED_TODAY,
} from "../../planner/sharedFixtures.ts";
import { SharedCapacity, type SharedCapacityProps } from "../SharedCapacity/SharedCapacity.tsx";
import { componentDocs } from "../storyFrames.tsx";
import readme from "./README.md?raw";
import type { CalendarDaysOffData } from "./types.ts";

const build = (daysOff: Record<string, { start: string; end: string }[]> = {}) =>
  buildSharedModel({
    data: SHARED_DATA,
    today: SHARED_TODAY,
    releaseEnd: SHARED_RELEASE_END,
    releaseName: "R3",
    names: SHARED_NAMES,
    activities: SHARED_ACTIVITIES,
    daysOff,
  });

const range = (
  days: string[],
  a: string,
  b: string,
  kind: CalendarDifference["kind"] = "toAdd",
): CalendarDifference => ({
  kind,
  start: days[0] as string,
  end: days.at(-1) as string,
  days,
  sprints: [
    { teamId: "a", sprintId: a },
    { teamId: "b", sprintId: b },
  ],
});

const DEC = range(["2026-12-17", "2026-12-18"], "42", "13");
const JAN_5 = range(["2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"], "44", "14");
/** Over a weekend: Friday and Monday. */
const JAN_22 = range(["2027-01-22", "2027-01-25"], "45", "15");
const ONLY_THERE = range(
  ["2027-01-11", "2027-01-12", "2027-01-13", "2027-01-14", "2027-01-15"],
  "44",
  "15",
  "onlyInAzureDevOps",
);
const IGNORED = ["2027-01-28", "2027-01-29"];

const data = (extra: Partial<CalendarDaysOffData> = {}): CalendarDaysOffData => ({
  differences: [DEC, JAN_5, JAN_22],
  ignored: [],
  onAdd: () => {},
  onIgnore: () => {},
  onRestore: () => {},
  onRetry: () => {},
  onConnectAgain: () => {},
  ...extra,
});

/** The list's open state, as the planner holds it. */
function Row({ open = true, ...props }: SharedCapacityProps & { open?: boolean }) {
  const [shown, setShown] = useState(open);
  return (
    // The Capacity planner's panel, with room under the row for the list.
    <div style={{ width: 700, minHeight: 700, overflowX: "auto" }}>
      <SharedCapacity {...props} me="you" calendarListOpen={shown} onCalendarListOpen={setShown} />
    </div>
  );
}

const meta = {
  title: "Layout/CalendarDaysOff",
  component: Row,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 8 },
  },
  args: { model: build() },
} satisfies Meta<typeof Row>;
export default meta;
type Story = StoryObj<typeof meta>;

/** One range: the mark, the button with the number of days and the list, with no footer. */
export const ToAdd: Story = { args: { calendar: data({ differences: [DEC] }) } };

/** The closed row: marks and button only. */
export const Closed: Story = { args: { calendar: data(), open: false } };

export const SeveralRanges: Story = {
  args: { calendar: data({ differences: [DEC, JAN_5, JAN_22, ONLY_THERE], ignored: IGNORED }) },
};

/** Add… on a range: each team sprint it writes to. */
export const Confirmation: Story = {
  args: { calendar: data({ initialConfirm: JAN_5.start }) },
};

/** The weekend is not in the days listed. */
export const ConfirmationOverWeekend: Story = {
  args: { calendar: data({ initialConfirm: JAN_22.start }) },
};

/** Nothing to add: the button has no number and the row no mark. */
export const OnlyInAzureDevOps: Story = {
  args: { calendar: data({ differences: [ONLY_THERE] }) },
};

export const Ignored: Story = {
  args: { calendar: data({ differences: [DEC], ignored: IGNORED }) },
};

/** Nothing to compare: Azure DevOps has every day off of the calendar. */
export const NothingToCompare: Story = { args: { calendar: data({ differences: [] }) } };

/** Add… is disabled; Ignore and Restore still work. */
export const PlanLocked: Story = {
  args: { readOnly: true, calendar: data({ ignored: IGNORED }) },
};

/** After Add: the range left the list and the row shows a day off being written. */
export const Writing: Story = {
  args: {
    model: build({
      you: [
        { start: "2026-12-17", end: "2026-12-18" },
        { start: "2026-12-24", end: "2027-01-01" },
        { start: "2027-01-11", end: "2027-01-15" },
      ],
    }),
    writeStates: { "you|daysOff": { state: "writing" } },
    calendar: data({ differences: [JAN_5, JAN_22] }),
    open: false,
  },
};

export const Conflict: Story = {
  args: { calendar: data({ differences: [DEC], conflict: true }) },
};

/** The last dates read, under 7 days old, still show. */
export const NotRead: Story = {
  args: {
    calendar: data({
      differences: [DEC, JAN_5],
      ignored: IGNORED,
      notRead: { since: "2026-12-08" },
    }),
  },
};

/** Over 7 days: no marks and no number. */
export const NotReadTooOld: Story = {
  args: { calendar: data({ notRead: { since: "2026-12-01", tooOld: true } }) },
};
