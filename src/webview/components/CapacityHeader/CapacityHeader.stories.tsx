import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef, type ComponentProps } from "react";
import { T } from "../../../../design/data.ts";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { BoardZoom } from "../BoardZoom/BoardZoom.tsx";
import { ChangeLogPanel } from "../ChangeLogPanel/ChangeLogPanel.tsx";
import { CapacityHeader } from "./CapacityHeader.tsx";

const meta = {
  title: "Layout/CapacityHeader",
  component: CapacityHeader,
  parameters: {
    docs: { description: { component: componentDocs(readme) } },
    boardsUI: { layout: "stack", padding: 8 },
  },
  decorators: [
    (Story) => (
      <div style={{ width: 668 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof CapacityHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

/** No changes yet: no Changes button. */
export const NoChanges: Story = { args: { grouping: "team", onRefresh: () => undefined } };
/** The board's tools: Compact rows (on) and the zoom, after the lock and before Refresh. */
export const Tools: Story = {
  args: {
    grouping: "members",
    lock: { locked: false, minutesLeft: 9 },
    density: "compact",
    zoom: <BoardZoom percent={125} atMin={false} atMax={false} />,
    onLegend: () => undefined,
    onRefresh: () => undefined,
  },
};
/** The release has a Changes group: the button with its count, in all three views. */
export const WithChanges: Story = {
  args: { grouping: "team", changes: 3, onRefresh: () => undefined },
};
export const ByPersonChanges: Story = { args: { grouping: "person", changes: 1 } };
export const MembersChanges: Story = {
  args: { grouping: "members", changes: 2, lock: { locked: false, minutesLeft: 9 } },
};
/** The panel is open: the button is expanded, the popover sits under it. */
export const PanelOpen: Story = {
  args: { grouping: "members", changes: 2, logOpen: true },
  render: (args) => <PanelOpenDemo {...args} />,
};

function PanelOpenDemo(args: ComponentProps<typeof CapacityHeader>) {
  const logRef = useRef<HTMLButtonElement>(null);
  return (
    <div style={{ height: 460 }}>
      <CapacityHeader {...args} logRef={logRef} />
      <ChangeLogPanel
        open
        anchor={logRef}
        subtitle="2 changes"
        groups={[
          {
            id: "g2",
            at: Date.now(),
            title: "Ana Ruiz · Team A · Sprint 4",
            state: "applied",
            lines: [{ id: 0, rev: 1, field: "Development", old: "3", new: "3.5" }],
          },
          {
            id: "g1",
            at: Date.now() - 3_600_000,
            title: "Ana Ruiz · Days off",
            state: "applied",
            lines: [{ id: 0, rev: 1, field: "Days off", old: "none", new: "Dec 22 to Jan 6" }],
          },
        ]}
      />
    </div>
  );
}

const how = "days off counted";
const guide = { onGuide: () => undefined };
const PBI = `${T.Pbi.name} estimates`;
/** The summary line (047/FR-009), one story per mode, conversion and activity rule. */
export const SummaryTaskHoursTotal: Story = {
  args: {
    grouping: "team",
    summary: `Task hours · ${how} · activity hours are a guide`,
    ...guide,
  },
};
export const SummaryTaskHoursPerActivity: Story = {
  args: {
    grouping: "team",
    summary: `Task hours · ${how} · each activity's hours are its limit`,
    ...guide,
  },
};
export const SummaryVelocityTotal: Story = {
  args: {
    grouping: "team",
    summary: `${PBI} · velocity share (last 3 sprints) · ${how} · activity hours are a guide`,
    ...guide,
  },
};
export const SummaryRatioPerActivity: Story = {
  args: {
    grouping: "team",
    summary: `${PBI} · fixed ratio (8 h = 1 unit at 70 %) · ${how} · each activity's hours are its limit`,
    ...guide,
  },
};
/** Capacity Off: the prompt instead of the settings button. */
export const Off: Story = { args: { grouping: "team", off: true } };
export const MembersOff: Story = { args: { grouping: "members", off: true } };

/** The plan is locked: "Edit plan". */
export const Locked: Story = { args: { grouping: "members", changes: 1, lock: { locked: true } } };
/** Every tool at once, on one line in the narrowest panel (700 px less its gutters). */
export const AllTools: Story = {
  args: {
    grouping: "members",
    changes: 3,
    lock: { locked: false, minutesLeft: 9 },
    onRefresh: () => undefined,
    onLegend: () => undefined,
    onSettings: () => undefined,
  },
};
/** Editing: the amber button with the minutes left. */
export const Editing: Story = {
  args: { grouping: "team", lock: { locked: false, minutesLeft: 9 } },
};

/** A load (the plan or the capacity) is running: Refresh turns. */
export const RefreshLoading: Story = {
  args: { grouping: "team", loading: true, onRefresh: () => undefined },
};
