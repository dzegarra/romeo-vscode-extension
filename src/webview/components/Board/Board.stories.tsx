import type { Meta, StoryObj } from "@storybook/react-vite";
import type { CSSProperties } from "react";
import readme from "./README.md?raw";
import { componentDocs } from "../storyFrames.tsx";
import { Avatar } from "../Avatar/Avatar.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import { GroupHeader } from "./GroupHeader.tsx";
import { RowLabel } from "./RowLabel.tsx";
import { SectionHeader } from "./SectionHeader.tsx";

const frame = {
  width: 700,
  "--label-width": "180px",
  "--section-col": "140px",
} as CSSProperties;

const meta = {
  title: "Board/Parts",
  parameters: { docs: { description: { component: componentDocs(readme) } } },
  decorators: [
    (Story) => (
      <div
        className="overflow-auto border border-hairline bg-[var(--page,var(--bg))]"
        style={frame}
      >
        <div style={{ width: 1100 }}>
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const noop = () => undefined;

const rows = (
  <>
    <GroupHeader title="Development" count="2" fold={{ open: true, onToggle: noop }} />
    {["User 2", "User 3"].map((n) => (
      <div key={n} className="flex border-t border-hairline">
        <RowLabel
          strong
          lead={<Avatar name={n} size="sm" card={false} />}
          title={n}
          lines={["Frontend"]}
        />
      </div>
    ))}
    <GroupHeader title="Testing" count="1" fold={{ open: false, onToggle: noop }} />
  </>
);

/** A team, open: the cell spans its first row, its groups and its rows. */
export const SectionOpen: Story = {
  render: () => (
    <SectionHeader
      placement="column"
      title="Team Alpha"
      colour="var(--team-2)"
      fold={{ open: true, onToggle: noop }}
      lead={<TeamBadge name="Team Alpha" />}
      meta="3 people"
      laneLabel="Team sprints"
      lane={<span className="px-2 text-caption text-fg-muted">Sprint 41 · Nov 2–13</span>}
    >
      {rows}
    </SectionHeader>
  ),
};

/** Folded: the cell and its first row. */
export const SectionFolded: Story = {
  render: () => (
    <SectionHeader
      placement="column"
      title="Iris Mendel"
      colour="hsl(210 55% 45%)"
      fold={{ open: false, onToggle: noop }}
      lead={<Avatar name="Iris Mendel" size="md" card={false} />}
      meta="3 open · 1 done"
      laneLabel="Frontend"
      lane={<span className="px-2 text-meta text-fg-muted">1 needs you</span>}
    />
  ),
};

/** A group that needs attention, with its button after the pinned column. */
export const GroupWarning: Story = {
  render: () => (
    <GroupHeader
      title="No activity"
      count="1"
      tone="warning"
      actions={<span className="text-caption text-fg-muted">Set activities…</span>}
    />
  ),
};

/** Row labels: normal with lines, compact, and the chevron's room kept. */
export const RowLabels: Story = {
  render: () => (
    <>
      {[
        <RowLabel
          key="a"
          title="Export the audit log"
          lines={["Iris waits"]}
          fold={{ open: false, onToggle: noop }}
        />,
        <RowLabel key="b" title="Throttle requests" lines={["your review 5 h"]} foldSpace />,
        <RowLabel
          key="c"
          density="compact"
          title="Export times out"
          lines={["your #124 waits"]}
          foldSpace
        />,
      ].map((label, i) => (
        <div
          key={i}
          className="flex border-t border-hairline"
          style={{ "--label-width": "320px" } as CSSProperties}
        >
          {label}
        </div>
      ))}
    </>
  ),
};
