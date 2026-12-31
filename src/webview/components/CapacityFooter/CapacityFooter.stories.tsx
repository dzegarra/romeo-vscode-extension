import type { Meta, StoryObj } from "@storybook/react-vite";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { EditingLine } from "../EditingLine/EditingLine.tsx";
import { CapacityFooter } from "./CapacityFooter.tsx";

const meta = {
  title: "Layout/CapacityFooter",
  component: CapacityFooter,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 0 },
  },
  decorators: [
    (Story) => (
      <div style={{ width: 700 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof CapacityFooter>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { args: {} };
/** Nothing is loading and everything is the latest: "Up to date" at the left. */
export const UpToDate: Story = { args: { upToDate: true } };
export const Reading: Story = { args: { progress: "Reading capacity…", busy: true } };
export const Writing: Story = { args: { progress: "Writing capacity…", busy: true } };
export const WarningsAndNotes: Story = {
  args: {
    warnings: [{ text: "3 items assigned outside" }, { text: "4 without activity" }],
    notes: [{ text: "No velocity yet" }, { text: "1 activity rule matches nothing" }],
  },
};
export const WriteError: Story = {
  args: { error: "Could not write the capacity: the team is read-only.", onRetry: () => undefined },
};
export const NotSaved: Story = {
  args: { unsaved: 2, onShowUnsaved: () => undefined },
};
export const AllStates: Story = {
  args: {
    progress: "Writing capacity…",
    busy: true,
    warnings: [{ text: "3 items assigned outside" }],
    notes: [{ text: "No velocity yet" }],
    error: "Could not write the capacity.",
    onRetry: () => undefined,
    unsaved: 1,
    onShowUnsaved: () => undefined,
  },
};

// My calendar (061 FR-008, FR-010).
const calendar = { upToDate: true, onShowCalendarDays: () => undefined };
const unread = {
  calendarUnread: { since: "Dec 8" },
  onRetryCalendar: () => undefined,
  onReconnectCalendar: () => undefined,
};
export const CalendarDays: Story = { args: { ...calendar, calendarDays: 8 } };
export const CalendarOneDay: Story = { args: { ...calendar, calendarDays: 1 } };
export const CalendarNotRead: Story = { args: { upToDate: true, ...unread } };
export const CalendarRetrying: Story = {
  args: { upToDate: true, ...unread, calendarUnread: { since: "Dec 8", retrying: true } },
};
export const CalendarNotReadWithDays: Story = {
  args: { ...calendar, ...unread, calendarDays: 8 },
};
export const CalendarWithAll: Story = {
  args: {
    ...calendar,
    calendarDays: 8,
    warnings: [{ text: "3 items assigned outside" }],
    notes: [{ text: "No velocity yet" }],
    unsaved: 2,
    onShowUnsaved: () => undefined,
  },
};

// Edit mode (059 FR-004).
const editing = { line: <EditingLine minutes={4} />, editing: true };
export const Editing: Story = { args: { ...editing, upToDate: true } };
export const EditingWithWarnings: Story = {
  args: {
    ...editing,
    warnings: [{ text: "3 items assigned outside" }],
    unsaved: 2,
    onShowUnsaved: () => undefined,
  },
};
export const EditingWhileWriting: Story = {
  args: { ...editing, progress: "Writing capacity…", busy: true },
};
export const EditingAllStates: Story = {
  args: { ...AllStates.args, ...editing },
};

const light = { globals: { theme: "light" } };
export const EditingLight: Story = { ...Editing, ...light };
export const EditingWithWarningsLight: Story = { ...EditingWithWarnings, ...light };
export const EditingWhileWritingLight: Story = { ...EditingWhileWriting, ...light };
export const EditingAllStatesLight: Story = { ...EditingAllStates, ...light };
export const CalendarDaysLight: Story = { ...CalendarDays, ...light };
export const CalendarNotReadLight: Story = { ...CalendarNotRead, ...light };
export const CalendarRetryingLight: Story = { ...CalendarRetrying, ...light };
export const CalendarNotReadWithDaysLight: Story = { ...CalendarNotReadWithDays, ...light };
export const CalendarWithAllLight: Story = { ...CalendarWithAll, ...light };
