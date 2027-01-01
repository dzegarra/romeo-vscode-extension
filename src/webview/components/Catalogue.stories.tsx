import { composeStories, type Meta, type StoryObj } from "@storybook/react-vite";
import { Fragment, useState, type CSSProperties, type ReactNode } from "react";
import { AvatarFace, type AvatarFaceProps } from "./Avatar/AvatarFace.tsx";
import { Badge, type BadgeTone } from "./Badge/Badge.tsx";
import { Banner } from "./Banner/Banner.tsx";
import { BoardAxis } from "./BoardAxis/BoardAxis.tsx";
import { NowLine as BoardNowLine } from "./BoardAxis/NowLine.tsx";
import {
  day as boardDay,
  LABEL_W as BOARD_LABEL_W,
  rowsOf,
  scaleOf,
  TODAY as BOARD_TODAY,
} from "./BoardAxis/boardFixture.ts";
import { BoardGrid } from "./BoardGrid/BoardGrid.tsx";
import * as branchStories from "./BranchLane/BranchLane.stories.tsx";
import { BranchLane, type BranchLaneProps } from "./BranchLane/BranchLane.tsx";
import { DEFAULT_DAY_WIDTH, gridVars } from "./dayGrid.ts";
import * as arrowStories from "./ArrowLayer/ArrowLayer.stories.tsx";
import * as trackStories from "./TrackBars/TrackBars.stories.tsx";
import * as miniTrackStories from "./MiniTrack/MiniTrack.stories.tsx";
import * as phaseStories from "./PhaseTimeline/PhaseTimeline.stories.tsx";
import * as stateBarStories from "./StateBar/StateBar.stories.tsx";
import * as dragStories from "./DragLayer/DragLayer.stories.tsx";
import { PlanCard, type PlanCardProps } from "./PlanCard/PlanCard.tsx";
import * as cardStories from "./PlanCard/PlanCard.stories.tsx";
import { PlanCardItem, type PlanCardItemProps } from "./PlanCardItem/PlanCardItem.tsx";
import * as cardItemStories from "./PlanCardItem/PlanCardItem.stories.tsx";
import * as stripStories from "./ReleaseStrip/ReleaseStrip.stories.tsx";
import { ReleaseStrip, type ReleaseStripProps } from "./ReleaseStrip/ReleaseStrip.tsx";
import * as sharedStories from "./SharedCapacity/SharedCapacity.stories.tsx";
import { SharedCapacity, type SharedCapacityProps } from "./SharedCapacity/SharedCapacity.tsx";
import * as childStories from "./TimelineChildRows/TimelineChildRows.stories.tsx";
import {
  TimelineChildRows,
  type TimelineChildRowsProps,
} from "./TimelineChildRows/TimelineChildRows.tsx";
import * as rowStories from "./TimelineRow/TimelineRow.stories.tsx";
import { TimelineRow, type TimelineRowProps } from "./TimelineRow/TimelineRow.tsx";
import { GroupHeader } from "./Board/GroupHeader.tsx";
import { RowLabel } from "./Board/RowLabel.tsx";
import { SectionHeader } from "./Board/SectionHeader.tsx";
import { Avatar } from "./Avatar/Avatar.tsx";
import { rowSprintsFor } from "../../core/board/sprintRows.ts";
import { nowPosition } from "../../core/board/timeScale.ts";
import { Button } from "./Button/Button.tsx";
import { SplitButton } from "./Button/SplitButton.tsx";
import { Glyph, type GlyphName } from "./icons.tsx";
import { KnownValues, type RuleValuesState } from "./CapacitySettings/KnownValues.tsx";
import { parseDay, type Day } from "../../core/planner/dates.ts";
import { cn } from "../lib/cn.ts";
import { menu } from "../lib/menu.ts";
import { DaysOffCalendar } from "./DaysOffCalendar/DaysOffCalendar.tsx";
import { calendarMonths, type OffBand } from "./SharedCapacity/model.ts";
import { popover } from "./ui/popover/variants.ts";
import { Tabs, type TabItem } from "./Tabs/Tabs.tsx";
import { Segments } from "./Button/Segments.tsx";
import { Chip } from "./Chip/Chip.tsx";
import { CheckboxField, RadioField, SwitchField } from "./Field/ChoiceFields.tsx";
import { Field } from "./Field/Field.tsx";
import { FilterChip } from "./FilterChip/FilterChip.tsx";
import { CoverageBadge } from "./CoverageBadge/CoverageBadge.tsx";
import { Marker } from "./Marker/Marker.tsx";
import { Menu, MenuCheckItem, MenuItem, MenuLabel, MenuSeparator } from "./Menu/Menu.tsx";
import { MetaBadge } from "./MetaBadge/MetaBadge.tsx";
import { PopoverCard } from "./Popover/Popover.tsx";
import { WorkItemHoverCard } from "./Popover/WorkItemHover.tsx";
import { PlanBadge } from "./PlanBadge/PlanBadge.tsx";
import { RefBadge } from "./RefBadge/RefBadge.tsx";
import { ScopeToggle, type ScopeValue } from "./ScopeToggle/ScopeToggle.tsx";
import { Select } from "./Select/Select.tsx";
import { StateMarker } from "./StateMarker/StateMarker.tsx";
import { Hint } from "./Hint/Hint.tsx";
import { Skeleton } from "./Skeleton/Skeleton.tsx";
import { Spinner } from "./Spinner/Spinner.tsx";
import { StateBar } from "./StateBar/StateBar.tsx";
import { SnoozedChip } from "./SnoozedChip/SnoozedChip.tsx";
import { SprintChip } from "./SprintChip/SprintChip.tsx";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./Table/Table.tsx";
import { Toast } from "./Toast/Toast.tsx";
import { TeamBadge } from "./TeamBadge/TeamBadge.tsx";
import { TargetPicker } from "./TargetPicker/TargetPicker.tsx";
import { DateField } from "./TextField/DateField.tsx";
import { SearchField } from "./SearchField/SearchField.tsx";
import { NumberField, TextareaField, TextField } from "./TextField/TextField.tsx";
import { ZzBadge } from "./ZzBadge/ZzBadge.tsx";
import { RADIUS, SPACING, TYPE } from "../../../design/tokens.ts";

// The catalogue every control is checked against (057 FR-007). Each section lays out a 700 px strip
// (the panel width: rows are variant x size, columns are states) and a 300 px strip (the sidebar
// subset, in place). The theme is the Storybook toolbar's. Reference: canvas board "Catalogue page".
const meta = {
  title: "Design system/Catalogue",
  parameters: { layout: "fullscreen" },
  // The catalogue is its own docs; one page per story is enough.
  tags: ["!autodocs"],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

// ---------------------------------------------------------------- layout

const Cap = ({ children }: { children: ReactNode }) => (
  <span className="font-mono text-id text-fg-muted">{children}</span>
);

/** One family: its two strips side by side. */
function Family({ wide, narrow }: { wide: ReactNode; narrow: ReactNode }) {
  return (
    <div className="flex items-start gap-6 bg-page p-6 text-fg">
      <div className="flex shrink-0 flex-col gap-2">
        <Cap>700 px</Cap>
        <div className="flex min-w-175 flex-col gap-4 rounded-xs border border-dashed border-hairline p-4">
          {wide}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Cap>300 px</Cap>
        <div className="flex w-75 flex-col gap-2 rounded-xs border border-dashed border-hairline px-2 pt-2 pb-4">
          {narrow}
        </div>
      </div>
    </div>
  );
}

/** Rows are variants, columns are states. */
function Matrix({ cols, rows }: { cols: string[]; rows: [string, ReactNode[]][] }) {
  return (
    <div
      className="grid items-start justify-items-start gap-x-6 gap-y-3"
      // Columns take their content's width, so no state cell overlaps the next.
      style={{ gridTemplateColumns: `6rem repeat(${cols.length}, max-content)` }}
    >
      <span />
      {cols.map((c) => (
        <Cap key={c}>{c}</Cap>
      ))}
      {rows.map(([name, cells]) => (
        <Row key={name} name={name} cells={cells} />
      ))}
    </div>
  );
}

function Row({ name, cells }: { name: string; cells: ReactNode[] }) {
  return (
    <>
      <span className="pt-2">
        <Cap>{name}</Cap>
      </span>
      {cells.map((c, i) => (
        <span key={i} className="inline-flex min-w-0 items-center gap-1">
          {c ?? <Cap>-</Cap>}
        </span>
      ))}
    </>
  );
}

const Group = ({ children }: { children: ReactNode }) => (
  <span className="px-2 py-1.5 text-caption font-semibold tracking-wide text-fg-muted uppercase">
    {children}
  </span>
);

/** A card as the sidebar draws it, to show a control in place. */
const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="flex flex-col gap-1.5 rounded-xl bg-raised p-4">
    <span className="text-title font-medium">{title}</span>
    {children}
  </div>
);

const Sub = ({ children }: { children: ReactNode }) => (
  <p className="m-0 text-meta text-fg-muted">{children}</p>
);

// ---------------------------------------------------------------- Buttons

const SEGMENT_OPTIONS = [
  { value: "a", label: "Mine" },
  { value: "b", label: "Team" },
  { value: "c", label: "All", disabled: true },
];

/** The segments in their states, each under its caption; every cell is as tall as the default size. */
function SegmentsDemo({ narrow }: { narrow?: boolean }) {
  const [v, setV] = useState("a");
  const cell = (caption: string, control: ReactNode) => (
    <div className="flex flex-col items-start gap-1">
      <div className="flex h-8 items-center">{control}</div>
      <Cap>{caption}</Cap>
    </div>
  );
  return (
    <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
      {narrow ? null : <Cap>segments</Cap>}
      {cell(
        "default",
        <Segments label="Scope" value={v} onChange={setV} options={SEGMENT_OPTIONS} />,
      )}
      {cell(
        "compact",
        <Segments
          label="Scope compact"
          compact
          value={v}
          onChange={setV}
          options={SEGMENT_OPTIONS}
        />,
      )}
      {cell(
        "disabled",
        <Segments
          label="Scope disabled"
          disabled
          value={v}
          onChange={setV}
          options={SEGMENT_OPTIONS}
        />,
      )}
    </div>
  );
}

function ButtonsWide() {
  const [scope, setScope] = useState<ScopeValue>("mine");
  const states = ["default", "focus", "disabled", "busy"];
  const text = (
    name: string,
    variant: "primary" | "secondary" | "ghost" | "link",
    label: string,
    compact?: boolean,
    busy = true,
  ): [string, ReactNode[]] => [
    name,
    [
      <Button key="d" variant={variant} compact={compact}>
        {label}
      </Button>,
      <Button key="f" variant={variant} compact={compact} focused>
        {label}
      </Button>,
      <Button key="x" variant={variant} compact={compact} disabled>
        {label}
      </Button>,
      busy ? (
        <Button key="b" variant={variant} compact={compact} busy busyLabel={`${label}…`}>
          {label}
        </Button>
      ) : null,
    ],
  ];
  const withIcon = (
    name: string,
    variant: "ghost" | "warning",
    compact: boolean,
    glyph: "plus" | "check" = "plus",
    label = "Add",
  ): [string, ReactNode[]] => [
    name,
    [
      <Button key="d" variant={variant} compact={compact} icon={glyph}>
        {label}
      </Button>,
      <Button key="f" variant={variant} compact={compact} icon={glyph} focused>
        {label}
      </Button>,
      <Button key="x" variant={variant} compact={compact} icon={glyph} disabled>
        {label}
      </Button>,
      null,
    ],
  ];
  const inline = (name: string, variant: "link" | "raw", label: string): [string, ReactNode[]] => [
    name,
    [
      <Button key="d" variant={variant} inline>
        {label}
      </Button>,
      <Button key="f" variant={variant} inline focused>
        {label}
      </Button>,
      <Button key="x" variant={variant} inline disabled>
        {label}
      </Button>,
      null,
    ],
  ];
  const icon = (name: string, compact: boolean, glyph: "refresh" | "x"): [string, ReactNode[]] => [
    name,
    [
      <Button key="d" variant="icon" compact={compact} icon={glyph} label="Refresh" />,
      <Button key="f" variant="icon" compact={compact} icon={glyph} label="Refresh" focused />,
      <Button key="x" variant="icon" compact={compact} icon={glyph} label="Refresh" disabled />,
      <Button
        key="b"
        variant="icon"
        compact={compact}
        icon={glyph}
        label="Refresh"
        busy
        busyLabel="Refreshing…"
      />,
    ],
  ];
  return (
    <>
      <Matrix
        cols={states}
        rows={[
          text("primary · sm", "primary", "Save"),
          text("secondary · sm", "secondary", "Cancel"),
          text("secondary · xs", "secondary", "Retry", true),
          text("ghost · sm", "ghost", "Discard", false, false),
          withIcon("ghost · xs", "ghost", true),
          withIcon("warning · xs", "warning", true, "check", "Done"),
          text("link · xs", "link", "New branch", true, false),
          inline("link · inline", "link", "Show all"),
          inline("raw · inline", "raw", "Sprint 3 ▾"),
          icon("icon-sm · 32", false, "refresh"),
          icon("icon-xs · 24", true, "x"),
        ]}
      />
      <Matrix
        cols={["off", "on", "on + focus", "disabled"]}
        rows={[
          [
            "icon toggle",
            [
              <Button key="1" variant="icon" icon="list-checks" label="Rows" />,
              <Button key="2" variant="icon" icon="list-checks" label="Rows" pressed />,
              <Button key="3" variant="icon" icon="list-checks" label="Rows" pressed focused />,
              <Button key="4" variant="icon" icon="list-checks" label="Rows" pressed disabled />,
            ],
          ],
          [
            "text toggle",
            [
              <Button key="1">Edit</Button>,
              <Button key="2" pressed>
                Editing
              </Button>,
              <Button key="3" pressed focused>
                Editing
              </Button>,
              <Button key="4" pressed disabled>
                Editing
              </Button>,
            ],
          ],
          [
            "chip",
            [
              <Chip key="1" label="Bug" onClick={() => {}} pressed={false} />,
              <Chip key="2" label="Bug" onClick={() => {}} pressed />,
              <Chip key="3" label="Bug" onClick={() => {}} pressed focused />,
              <Chip key="4" label="Bug" onClick={() => {}} pressed disabled />,
            ],
          ],
        ]}
      />
      <div className="flex items-center gap-3">
        <Cap>segment</Cap>
        <ScopeToggle value={scope} onChange={setScope} />
        <ScopeToggle value="mine" disabled disabledReason="Not connected" />
        <Cap>default · disabled</Cap>
      </div>
      <SegmentsDemo />
    </>
  );
}

function ButtonsNarrow() {
  const [scope, setScope] = useState<ScopeValue>("mine");
  return (
    <>
      <Group>Toolbar</Group>
      <div className="flex items-center gap-1.5 px-2">
        <ScopeToggle value={scope} onChange={setScope} />
        <span className="flex-1" />
        <Button variant="icon" compact icon="refresh" label="Refresh" />
        <Button variant="icon" compact icon="more" label="More" />
        <Button variant="warning" compact icon="check">
          Done
        </Button>
      </div>
      <Group>Segments</Group>
      <div className="px-2">
        <SegmentsDemo narrow />
      </div>
      <Group>Card actions</Group>
      <Card title="Fix the sign-in redirect">
        <div className="flex items-center gap-1.5">
          <Button compact icon="git-branch">
            Create branch
          </Button>
          <Button variant="ghost" compact icon="plus">
            Add
          </Button>
        </div>
      </Card>
    </>
  );
}

export const Buttons: Story = {
  render: () => <Family wide={<ButtonsWide />} narrow={<ButtonsNarrow />} />,
};

// ---------------------------------------------------------------- Badges

const TONES: [BadgeTone, string][] = [
  ["neutral", "neutral"],
  ["accent", "accent"],
  ["outline", "outline"],
  ["info", "info"],
  ["success", "success"],
  ["warning", "warning"],
  ["danger", "danger"],
];

function BadgesWide() {
  const label: Record<string, [string, string, string, string]> = {
    neutral: ["Customer", "P3", "2 days", "No team"],
    accent: ["5 days left", "Current", "Starts 23 Nov", ""],
    outline: ["Shared by 2 teams", "=", "2 snoozed", "Draft"],
    info: ["Review", "Active", "Sprint 12", "Sprint 12"],
    success: ["Ready", "Done", "", "92%"],
    warning: ["P2", "zZ 3d", "Waiting for #212", "65%"],
    danger: ["P1", "LATE", "CI failed", "41%"],
  };
  const glyph: Record<string, "clock" | "calendar" | "bell-off" | "x" | "check"> = {
    neutral: "clock",
    accent: "calendar",
    outline: "bell-off",
    info: "calendar",
    warning: "clock",
    danger: "x",
    success: "check",
  };
  return (
    <>
      <Matrix
        cols={["md 20", "sm 16", "with icon", "ghost"]}
        rows={TONES.map(([tone, name]): [string, ReactNode[]] => {
          const [md, sm, withIcon, ghost] = label[tone] ?? ["", "", "", ""];
          return [
            name,
            [
              md ? <Badge tone={tone}>{md}</Badge> : null,
              sm ? (
                <Badge tone={tone} size="sm">
                  {sm}
                </Badge>
              ) : null,
              withIcon ? (
                <Badge tone={tone} icon={glyph[tone]}>
                  {withIcon}
                </Badge>
              ) : null,
              ghost ? (
                <Badge tone={tone} ghost>
                  {ghost}
                </Badge>
              ) : null,
            ],
          ];
        })}
      />
      <Matrix
        cols={["md", "sm", "solid", "dashed"]}
        rows={[
          [
            "count",
            [
              <Badge key="1" tone="count">
                128
              </Badge>,
              <Badge key="2" tone="count" size="sm">
                9+
              </Badge>,
              <Badge key="3" tone="count" size="sm" solid>
                2
              </Badge>,
              null,
            ],
          ],
          [
            "color",
            [
              <Badge key="1" tone="color" color="var(--team-0)">
                Team A
              </Badge>,
              <Badge key="2" tone="color" size="sm" color="var(--team-1)">
                TB
              </Badge>,
              <Badge key="3" tone="color" size="sm" color="var(--link)" icon="git-branch" solid>
                124
              </Badge>,
              <Badge key="4" tone="outline" size="sm" dashed>
                Draft
              </Badge>,
            ],
          ],
        ]}
      />
      <Matrix
        cols={["default / on", "off", "focus", "disabled"]}
        rows={[
          [
            "toggle",
            [
              <Chip
                key="1"
                label="Bug"
                count={4}
                dot
                color="var(--danger)"
                onClick={() => {}}
                pressed
              />,
              <Chip
                key="2"
                label="Bug"
                count={4}
                dot
                color="var(--danger)"
                onClick={() => {}}
                off
              />,
              <Chip
                key="3"
                label="Bug"
                count={4}
                dot
                color="var(--danger)"
                onClick={() => {}}
                focused
              />,
              <Chip
                key="4"
                label="Bug"
                count={4}
                dot
                color="var(--danger)"
                onClick={() => {}}
                disabled
              />,
            ],
          ],
          [
            "removable",
            [
              <Chip key="1" label="Sprint 12" onRemove={() => {}} />,
              <Chip key="2" label="Team B" dot color="var(--team-1)" onRemove={() => {}} />,
              <Chip key="3" label="Sprint 12" onRemove={() => {}} focused />,
              <Chip key="4" label="Sprint 12" onRemove={() => {}} disabled />,
            ],
          ],
          [
            "clickable",
            [
              <Chip key="1" label="Area: Web" onClick={() => {}} />,
              null,
              <Chip key="3" label="Area: Web" onClick={() => {}} focused />,
              <Chip key="4" label="Area: Web" onClick={() => {}} disabled />,
            ],
          ],
        ]}
      />
      <Sub>Wrappers of the badge: each is the same kit badge with its meaning fixed.</Sub>
      <Matrix
        cols={["md", "sm", "variants", ""]}
        rows={[
          [
            "RefBadge",
            [
              <RefBadge key="1" kind="pr" id={124} state="active" />,
              <RefBadge key="2" kind="pr" id={125} state="draft" size="sm" />,
              <RefBadge key="3" kind="pr" id={126} state="merged" />,
              <RefBadge key="4" kind="pr" id={127} state="abandoned" />,
            ],
          ],
          [
            "MetaBadge",
            [
              <MetaBadge key="1" tag="Customer" />,
              <MetaBadge key="2" tag="Customer" size="sm" />,
              <MetaBadge key="3" priority={1} />,
              <MetaBadge key="4" priority={2} size="sm" />,
            ],
          ],
          [
            "PlanBadge",
            [
              <PlanBadge key="1" kind="late" />,
              <PlanBadge key="2" kind="same" />,
              <PlanBadge key="3" kind="sprint" />,
              null,
            ],
          ],
          [
            "TeamBadge",
            [
              <TeamBadge key="1" name="Team Alpha" />,
              <TeamBadge key="2" name="Team Beta" size="sm" />,
              null,
              null,
            ],
          ],
          ["ZzBadge", [<ZzBadge key="1" text="zZ 3d" />, null, null, null]],
          [
            "CoverageBadge",
            [
              <CoverageBadge key="1" percent={92} level="excellent" />,
              <CoverageBadge key="2" percent={65} level="fair" />,
              <CoverageBadge key="3" percent={41} level="low" labelled />,
              <CoverageBadge key="4" />,
            ],
          ],
          [
            "SprintChip",
            [
              <SprintChip key="1" name="Sprint 12" status="current" />,
              <SprintChip key="2" name="Sprint 11" status="finished" />,
              <SprintChip key="3" name="Sprint 13" status="future" />,
              null,
            ],
          ],
          [
            "SnoozedChip",
            [
              <SnoozedChip
                key="1"
                noun="team rule alerts"
                snoozed={[{ message: "Is Active but has no tasks", until: "until 15:30" }]}
              />,
              null,
              null,
              null,
            ],
          ],
          [
            "FilterChip",
            [
              <FilterChip
                key="1"
                label="Approved"
                hidden={false}
                count={3}
                marker={{ kind: "dot" }}
                color="var(--success)"
              />,
              <FilterChip
                key="2"
                label="Approved"
                hidden
                count={3}
                marker={{ kind: "dot" }}
                color="var(--success)"
              />,
              <FilterChip
                key="3"
                label="No PR"
                hidden={false}
                marker={{ glyph: "git-pr" }}
                focused
              />,
              null,
            ],
          ],
          [
            "Marker",
            [
              <Marker key="1" kind="notAssigned" assignee="User 2" />,
              <Marker key="2" kind="waiting" ids={[16, 17]} />,
              <Marker key="3" kind="duplicateOf" ids={[40]} />,
              <Marker key="4" kind="hasDuplicates" ids={[29]} />,
            ],
          ],
        ]}
      />
      <Sub>Each badge-like and what it is built from.</Sub>
      <Matrix
        cols={["built as", "", "", ""]}
        rows={[
          [
            "Sprint header",
            [
              <Badge key="1" tone="accent">
                5 days left
              </Badge>,
              <Cap key="2">tone accent</Cap>,
              null,
              null,
            ],
          ],
          [
            "Hint",
            [
              <Badge key="1" tone="neutral" ghost>
                No team
              </Badge>,
              <Cap key="2">tone neutral, ghost</Cap>,
              null,
              null,
            ],
          ],
          [
            "Structure",
            [
              <Badge key="1" tone="count">
                3
              </Badge>,
              <Cap key="2">tone count</Cap>,
              null,
              null,
            ],
          ],
          [
            "Count pills",
            [
              <Badge key="1" tone="count" size="sm">
                12
              </Badge>,
              <Badge key="2" tone="count" size="sm" solid>
                2
              </Badge>,
              <Cap key="3">tone count sm, solid for filters</Cap>,
              null,
            ],
          ],
          [
            "Tag chip",
            [<MetaBadge key="1" tag="Customer" />, <Cap key="2">uses MetaBadge</Cap>, null, null],
          ],
          [
            "StateMarker",
            [
              <StateMarker
                key="1"
                state={{ name: "Active", category: "InProgress", color: "#007acc" }}
              />,
              <Cap key="2">separate family, unchanged</Cap>,
              null,
              null,
            ],
          ],
        ]}
      />
      <Sub>Badges are never interactive; RefBadge and PlanBadge are wrappers.</Sub>
    </>
  );
}

function BadgesNarrow() {
  return (
    <>
      <Group>
        <span className="inline-flex items-center gap-1.5">
          Sprint 12 <Badge tone="accent">5 days left</Badge>
        </span>
      </Group>
      <Card title="Export the sprint report as CSV">
        <div className="flex flex-wrap items-center gap-1.5">
          <RefBadge kind="pr" id={124} state="active" size="sm" />
          <MetaBadge priority={1} size="sm" />
          <MetaBadge tag="Customer" size="sm" />
          <TeamBadge name="Team Alpha" size="sm" />
          <ZzBadge text="zZ 3d" />
        </div>
      </Card>
      <Group>Filters</Group>
      <div className="flex flex-wrap items-center gap-1.5 px-2">
        <Chip label="Sprint 12" onRemove={() => {}} />
        <Chip label="Team B" dot color="var(--team-1)" onRemove={() => {}} />
        <Chip label="Area: Web" onRemove={() => {}} disabled />
      </div>
      <Sub>Loading: values disabled until the list is read.</Sub>
      <div className="flex flex-wrap items-center gap-1.5 px-2">
        <Chip label="…" onClick={() => {}} disabled />
        <Chip label="…" onClick={() => {}} disabled />
      </div>
    </>
  );
}

export const Badges: Story = {
  render: () => <Family wide={<BadgesWide />} narrow={<BadgesNarrow />} />,
};

// ---------------------------------------------------------------- Table

function TableDemo() {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Category</TableHead>
          <TableHead scope="col">State</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableHead scope="rowgroup" rowSpan={2} className="align-top font-normal">
            InProgress
          </TableHead>
          <TableCell>Active</TableCell>
        </TableRow>
        <TableRow data-state="selected">
          <TableCell>Resolved</TableCell>
        </TableRow>
        <TableRow>
          <TableHead scope="rowgroup" className="font-normal">
            Completed
          </TableHead>
          <TableCell>Closed</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}

export const Tables: Story = {
  render: () => <Family wide={<TableDemo />} narrow={<TableDemo />} />,
};

// ---------------------------------------------------------------- Board

/** The board axis over its grid: the three precisions, one under the other, as a board draws them. */
function BoardDemo() {
  const now = nowPosition(new Date(2026, 11, 2, 10, 30));
  const rows = rowsOf(BOARD_TODAY, boardDay("2027-03-14"));
  const lane = 56;
  const precisions = [
    { name: "Month", scale: scaleOf(30 / 7, boardDay("2026-11-16"), boardDay("2027-03-14")) },
    { name: "Week", scale: scaleOf(80 / 7, boardDay("2026-11-16"), boardDay("2027-02-07")) },
    { name: "Day", scale: scaleOf(48, boardDay("2026-11-23"), boardDay("2026-12-20")) },
  ];
  return (
    <>
      {precisions.map(({ name, scale }) => (
        <div key={name} className="flex flex-col gap-1">
          <Cap>{name} precision</Cap>
          <div className="overflow-x-auto rounded-xs border border-hairline">
            <BoardAxis
              scale={scale}
              rows={rows}
              labelWidth={BOARD_LABEL_W}
              today={BOARD_TODAY}
              now={now}
              dateSlot="3 teams"
              ranges={
                name === "Day"
                  ? [
                      { kind: "band", from: boardDay("2026-11-28"), to: boardDay("2026-11-30") },
                      { kind: "band", from: boardDay("2026-12-05"), to: boardDay("2026-12-07") },
                      { kind: "band", from: boardDay("2026-12-12"), to: boardDay("2026-12-14") },
                      { kind: "mark", day: boardDay("2026-12-08"), text: "OFF" },
                    ]
                  : []
              }
            />
            <div className="relative" style={{ height: lane * 2, marginLeft: BOARD_LABEL_W }}>
              <BoardGrid
                scale={scale}
                currentSprint
                today={BOARD_TODAY}
                rowsBands={["Team A", "Team C"].map((team, i) => ({
                  top: i * lane,
                  height: lane,
                  sprints: rowSprintsFor(rows, team),
                }))}
                {...(name === "Day"
                  ? { bands: [{ from: boardDay("2026-11-28"), to: boardDay("2026-11-30") }] }
                  : {})}
              />
              <BoardNowLine x={scale.x(now)} />
            </div>
          </div>
        </div>
      ))}
    </>
  );
}

/** The board's parts (058 role 3): a section open and folded, its group headers and row labels. */
function BoardPartsDemo() {
  const [open, setOpen] = useState(true);
  const [group, setGroup] = useState(true);
  const noop = () => undefined;
  return (
    <div
      className="overflow-x-auto rounded-xs border border-hairline bg-page"
      style={{ "--label-width": "180px", "--section-col": "120px" } as CSSProperties}
    >
      <div style={{ width: 1000 }}>
        <SectionHeader
          placement="column"
          title="Team Alpha"
          colour="var(--team-2)"
          fold={{ open, onToggle: () => setOpen((o) => !o) }}
          lead={<TeamBadge name="Team Alpha" />}
          meta="3 people"
          laneLabel="Team sprints"
          lane={<span className="px-2 text-caption text-fg-muted">Sprint 41 · Nov 2–13</span>}
        >
          {open && (
            <>
              <GroupHeader
                title="Development"
                count="2"
                fold={{ open: group, onToggle: () => setGroup((o) => !o) }}
              />
              {group &&
                ["User 2", "User 3"].map((n) => (
                  <div key={n} className="flex border-t border-hairline">
                    <RowLabel
                      strong
                      lead={<Avatar name={n} size="sm" card={false} />}
                      title={n}
                      lines={["Frontend"]}
                    />
                  </div>
                ))}
              <GroupHeader title="No activity" count="1" tone="warning" variant="rest" />
              <div className="flex border-t border-hairline">
                <RowLabel density="compact" title="Throttle requests" lines={["5 h"]} foldSpace />
              </div>
            </>
          )}
        </SectionHeader>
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
      </div>
    </div>
  );
}

const barRows = composeStories(rowStories);
const barChildren = composeStories(childStories);
const barLanes = composeStories(branchStories);
const barShared = composeStories(sharedStories);
const barStrip = composeStories(stripStories);

/** The bars of every board (`Board/bar.module.css`): the real rows, with the arguments of their own stories. */
function BoardBarsDemo() {
  const { model, ...shared } = barShared.PastLocked.args as SharedCapacityProps;
  const rows = [
    barRows.Normal,
    barRows.Completed,
    barRows.PullRequest,
    barRows.WaitingBarsOverdue,
    barRows.CompletedCompact,
    barRows.PullRequestCompact,
  ];
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Cap>Items, pull requests, reviews, tasks, branch runs</Cap>
        <div
          className="overflow-x-auto rounded-xs border border-hairline"
          style={{ ...gridVars(DEFAULT_DAY_WIDTH, 12), ["--label-width" as string]: "180px" }}
        >
          {rows.map((story, i) => (
            <TimelineRow key={i} {...(story.args as TimelineRowProps)} />
          ))}
          <TimelineChildRows {...(barChildren.Default.args as TimelineChildRowsProps)} />
          <TimelineChildRows {...(barChildren.Compact.args as TimelineChildRowsProps)} />
          <BranchLane {...(barLanes.RedSpanWithMerge.args as BranchLaneProps)} />
        </div>
      </div>
      <div>
        <Cap>Sprint hours and days off</Cap>
        <div className="overflow-x-auto rounded-xs border border-hairline">
          <SharedCapacity
            {...({
              ...shared,
              model: model && { ...model, people: model.people.filter((p) => p.id === "u2") },
            } as SharedCapacityProps)}
          />
        </div>
      </div>
      <div>
        <Cap>Release strip</Cap>
        <ReleaseStrip {...(barStrip.WithMarks.args as ReleaseStripProps)} />
      </div>
    </div>
  );
}

const cards = composeStories(cardStories);
const cardItems = composeStories(cardItemStories);

/** The card on the board (058 role 5): the three looks and the states, with the arguments of their own stories. */
function BoardCardsDemo() {
  const parents = [
    cards.Epic,
    cards.EpicOpen,
    cards.EpicComfortable,
    cards.Feature,
    cards.FeatureOpen,
    cards.FeatureComfortable,
    cards.FeatureWithBadges,
    cards.NotPlanned,
  ];
  const items = [
    cardItems.Pbi,
    cardItems.Bug,
    cardItems.New,
    cardItems.Done,
    cardItems.Badges,
    cardItems.Selected,
    cardItems.Picked,
    cardItems.PickedDragged,
    cardItems.PendingSpinner,
    cardItems.EagleView,
  ];
  return (
    <div>
      <Cap>Cards: Epic (filled), Feature (outlined), PBI and bug (neutral)</Cap>
      <div className="grid max-w-2xl grid-cols-2 items-start gap-3 p-1">
        <div className="flex flex-col gap-3">
          {parents.map((story, i) => (
            <PlanCard key={i} {...(story.args as PlanCardProps)} />
          ))}
        </div>
        <div className="flex flex-col gap-3">
          {items.map((story, i) => (
            <PlanCardItem key={i} {...(story.args as PlanCardItemProps)} />
          ))}
        </div>
      </div>
    </div>
  );
}

const layerDrags = composeStories(dragStories);
const layerArrows = composeStories(arrowStories);

/** The layers over the board (058 role 6): the drop highlight with the card in the hand, and the arrows. */
function BoardLayersDemo() {
  return (
    <div className="flex flex-col gap-3">
      <Cap>Layers: drop allowed, drop refused, arrows at rest and of a hovered card</Cap>
      <layerDrags.Allowed />
      <layerDrags.GroupRefused />
      <layerArrows.Rest />
      <layerArrows.Hover />
    </div>
  );
}

const trackBars = composeStories(trackStories);
const miniTracks = composeStories(miniTrackStories);
const phases = composeStories(phaseStories);
const stateBars = composeStories(stateBarStories);

/** The tracks of the sidebar and the state bar of the details (058 role 8). */
function BoardTracksDemo() {
  return (
    <div className="flex flex-col gap-3">
      <Cap>Tracks and state bar</Cap>
      <trackBars.CiFailed />
      <miniTracks.AllStates />
      <phases.ManyMarks />
      <stateBars.AgileCurrent />
    </div>
  );
}

export const Board: Story = {
  render: () => (
    <Family
      wide={
        <>
          <BoardDemo />
          <Cap>Section, group headers and row labels</Cap>
          <BoardPartsDemo />
          <BoardBarsDemo />
          <BoardCardsDemo />
          <BoardLayersDemo />
          <BoardTracksDemo />
        </>
      }
      narrow={<BoardDemo />}
    />
  ),
};

// ---------------------------------------------------------------- Forms

const PICK_ROWS = [
  { path: "Project\\Release 2", name: "Release 2", depth: 1, past: false, pickable: true },
];
const HOURS = [
  { value: "4", label: "4 hours" },
  { value: "6", label: "6 hours" },
  { value: "8", label: "8 hours" },
];

function DateCell({
  initial,
  error,
  disabled,
}: {
  initial: Date | null;
  error?: string;
  disabled?: boolean;
}) {
  const [v, setV] = useState<Date | null>(initial);
  return (
    <DateField
      label="Date"
      hideLabel
      value={v}
      onValueChange={setV}
      error={error}
      disabled={disabled}
    />
  );
}

const DAY = new Date(2026, 11, 16);

function DatePair() {
  const [start, setStart] = useState<Date | null>(DAY);
  const [end, setEnd] = useState<Date | null>(new Date(2026, 11, 10));
  return (
    <div className="flex flex-col gap-3">
      <DateField label="Start" value={start} onValueChange={setStart} />
      <DateField
        label="End"
        value={end}
        onValueChange={setEnd}
        error={start && end && end < start ? "End is before start." : undefined}
      />
    </div>
  );
}

function FormsWide() {
  const states = ["empty", "filled", "error", "disabled", "read-only"];
  const num = (v: number | null, extra: { error?: string; disabled?: boolean } = {}) => (
    <NumberField label="Hours" hideLabel value={v} onValueChange={() => {}} compact {...extra} />
  );
  return (
    <>
      <Matrix
        cols={states}
        rows={[
          [
            "Input · sm",
            [
              <TextField key="1" label="Name" hideLabel placeholder="Name" />,
              <TextField key="2" label="Name" hideLabel defaultValue="points" />,
              <TextField
                key="3"
                label="Name"
                hideLabel
                defaultValue="points"
                error="Enter a name."
              />,
              <TextField key="4" label="Name" hideLabel defaultValue="points" disabled />,
              <TextField key="5" label="Name" hideLabel defaultValue="points" readOnly />,
            ],
          ],
          [
            "Input · xs",
            [
              <TextField key="1" label="Name" hideLabel compact placeholder="Name" />,
              <TextField key="2" label="Name" hideLabel compact defaultValue="points" />,
              <TextField
                key="3"
                label="Name"
                hideLabel
                compact
                defaultValue="points"
                error="Enter a name."
              />,
              <TextField key="4" label="Name" hideLabel compact defaultValue="points" disabled />,
              <TextField key="5" label="Name" hideLabel compact defaultValue="points" readOnly />,
            ],
          ],
          [
            "Search · sm",
            [
              <SearchField key="1" label="Filter" />,
              <SearchField key="2" label="Filter" value="login" />,
              <SearchField key="3" label="Filter" value="zzz" error="No match for “zzz”." />,
              <SearchField key="4" label="Filter" value="login" disabled />,
              null,
            ],
          ],
          [
            "Number · xs",
            [
              num(null),
              num(8),
              num(-2, { error: "Enter 0 to 24 hours." }),
              num(8, { disabled: true }),
              null,
            ],
          ],
          [
            "Select · sm",
            [
              <Select key="1" label="Hours" hideLabel options={HOURS} placeholder="Pick" />,
              <Select key="2" label="Hours" hideLabel options={HOURS} value="8" />,
              <Select
                key="3"
                label="Hours"
                hideLabel
                options={HOURS}
                value="8"
                error="Pick a value."
              />,
              <Select key="4" label="Hours" hideLabel options={HOURS} value="8" disabled />,
              null,
            ],
          ],
          [
            "Select · xs",
            [
              <Select key="1" label="Hours" hideLabel compact options={HOURS} placeholder="Pick" />,
              <Select key="2" label="Hours" hideLabel compact options={HOURS} value="8" />,
              <Select
                key="3"
                label="Hours"
                hideLabel
                compact
                options={HOURS}
                value="8"
                error="Pick a value."
              />,
              <Select key="4" label="Hours" hideLabel compact options={HOURS} value="8" disabled />,
              null,
            ],
          ],
          [
            "Search and pick",
            [
              <TargetPicker key="1" targets={PICK_ROWS} />,
              <TargetPicker key="2" targets={PICK_ROWS} value={PICK_ROWS[0]!.path} />,
              null,
              <TargetPicker key="4" targets={PICK_ROWS} value={PICK_ROWS[0]!.path} disabled />,
              null,
            ],
          ],
          [
            "Date · sm",
            [
              <DateCell key="1" initial={null} />,
              <DateCell key="2" initial={DAY} />,
              <DateCell key="3" initial={new Date(2026, 11, 10)} error="End is before start." />,
              <DateCell key="4" initial={DAY} disabled />,
              null,
            ],
          ],
          [
            "Textarea",
            [
              <TextareaField key="1" label="Notes" hideLabel placeholder="Notes" />,
              <TextareaField key="2" label="Notes" hideLabel defaultValue="Retry on 5xx." />,
              <TextareaField
                key="3"
                label="Notes"
                hideLabel
                defaultValue="Retry"
                error="Add more detail."
              />,
              <TextareaField key="4" label="Notes" hideLabel defaultValue="Locked" disabled />,
              <TextareaField
                key="5"
                label="Notes"
                hideLabel
                defaultValue="Set by the process."
                readOnly
              />,
            ],
          ],
        ]}
      />
      <div className="flex items-start gap-6">
        <div className="flex w-60 flex-col gap-2">
          <Cap>Select · open</Cap>
          <Select label="Hours" hideLabel options={HOURS} value="8" defaultOpen />
        </div>
        <div className="flex w-60 flex-col gap-2">
          <Cap>Date pair · error</Cap>
          <DatePair />
        </div>
      </div>
      <div className="h-40" aria-hidden="true" />
      <Matrix
        cols={["off", "on", "mixed"]}
        rows={[
          [
            "Checkbox",
            [
              <CheckboxField key="1" label="Off" checked={false} />,
              <CheckboxField key="2" label="On" checked />,
              <CheckboxField key="3" label="Mixed" indeterminate />,
            ],
          ],
          [
            "Switch",
            [
              <SwitchField key="1" label="Off" checked={false} />,
              <SwitchField key="2" label="On" checked />,
              <span key="3" />,
            ],
          ],
        ]}
      />
      <Matrix
        cols={["error", "disabled"]}
        rows={[
          [
            "Checkbox",
            [
              <CheckboxField key="4" label="Error" checked={false} error="Required." />,
              <CheckboxField key="5" label="Disabled" checked disabled />,
            ],
          ],
          [
            "Switch",
            [
              <SwitchField key="4" label="Error" checked={false} error="Required." />,
              <SwitchField key="5" label="Disabled" checked disabled />,
            ],
          ],
        ]}
      />
      <div className="flex items-start gap-6">
        <RadioField
          label="Radio"
          value="b"
          options={[
            { value: "a", label: "Option A" },
            { value: "b", label: "Option B" },
            { value: "c", label: "Option C", disabled: true },
          ]}
        />
        <div className="flex w-60 flex-col gap-2">
          <Cap>Field · vertical</Cap>
          <TextField label="Unit name" defaultValue="points" hint="Shown as 5 pts." />
        </div>
        <div className="flex w-75 flex-col gap-2">
          <Cap>Field · error</Cap>
          <TextField label="Daily target" defaultValue="-2" error="Enter 0 to 24 hours." />
        </div>
      </div>
    </>
  );
}

function FormsNarrow() {
  const [on, setOn] = useState(true);
  return (
    <>
      <div className="flex flex-col gap-2 px-2">
        <SearchField label="Search" placeholder="#41, a title, a branch" />
        <Select
          label="Period"
          hideLabel
          compact
          options={[{ value: "sprint", label: "This sprint" }]}
          value="sprint"
        />
      </div>
      <Card title="People">
        <CheckboxField label="You" checked />
        <CheckboxField label="User 2" checked={false} />
        <CheckboxField label="User 3 (through Team A)" checked disabled />
      </Card>
      <Card title="Scope">
        <RadioField
          label="Show"
          value="team"
          options={[
            { value: "team", label: "This team", hint: "Only Team A's sprints." },
            { value: "followed", label: "Followed teams" },
            { value: "none", label: "Nothing", disabled: true },
          ]}
        />
      </Card>
      <Card title="Options">
        <SwitchField label="Show weekends" checked={on} onCheckedChange={setOn} />
        <Field label="Group by" id="catalogue-group">
          <Select
            label="Group by"
            hideLabel
            options={[{ value: "sprint", label: "Sprint" }]}
            value="sprint"
          />
        </Field>
      </Card>
    </>
  );
}

export const Forms: Story = {
  render: () => <Family wide={<FormsWide />} narrow={<FormsNarrow />} />,
};

// ---------------------------------------------------------------- Menus and tabs

const TABS: TabItem[] = [
  { value: "now", label: "Now", count: 3, highlight: true },
  { value: "work", label: "Work", count: 12 },
  { value: "prs", label: "PRs" },
];
const CAPPED_TABS: TabItem[] = [
  { value: "now", label: "Now" },
  { value: "work", label: "Work", count: "9+" },
  { value: "prs", label: "PRs" },
];
const DISABLED_TABS: TabItem[] = [
  { value: "now", label: "Now", count: 3, highlight: true },
  { value: "work", label: "Work", count: 12 },
  { value: "prs", label: "PRs", disabled: true },
];

const branchRows = (
  <>
    <MenuLabel>Branch</MenuLabel>
    <MenuItem icon="git-branch">Open worktree</MenuItem>
    <MenuItem icon="refresh">Reload</MenuItem>
    <MenuItem end={<Glyph name="external" size={12} />}>See in Azure DevOps</MenuItem>
    <MenuItem icon="check" state>
      Checked out: feature/1234
    </MenuItem>
    <MenuItem icon="x" disabled>
      Disabled
    </MenuItem>
    <MenuSeparator />
    <MenuItem icon="trash" destructive>
      Delete branch
    </MenuItem>
  </>
);

const releaseRows = (
  <>
    <MenuCheckItem checked={false}>Release 1</MenuCheckItem>
    <MenuCheckItem checked>Release 2</MenuCheckItem>
    <MenuSeparator />
    <MenuCheckItem checked={false}>Date range…</MenuCheckItem>
  </>
);

const longRows = (
  <>
    <MenuItem icon="check" state>
      Checked out: feature/1234-a-very-long-branch-name
    </MenuItem>
    <MenuItem icon="refresh">Reload</MenuItem>
    <MenuSeparator />
    <MenuItem icon="trash" destructive>
      Delete branch
    </MenuItem>
  </>
);

function TabsDemo({ tabs = TABS, initial = "now" }: { tabs?: TabItem[]; initial?: string }) {
  const [value, setValue] = useState(initial);
  return <Tabs tabs={tabs} value={value} onValueChange={setValue} label="Sidebar" />;
}

/** A menu row drawn in the flow, for the states a pointer or the keyboard would set: the kit's own
 * row classes with the attributes Base UI puts on a highlighted, disabled or checked row. */
function StaticMenu({ children }: { children: ReactNode }) {
  return (
    <div
      role="menu"
      className={`${menu({ size: "sm" }).surface()} flex w-(--menu-min) min-w-0! flex-col`}
    >
      {children}
    </div>
  );
}

function StaticRow({
  icon,
  destructive,
  highlighted,
  disabled,
  checked,
  children,
}: {
  icon?: GlyphName;
  destructive?: boolean;
  highlighted?: boolean;
  disabled?: boolean;
  checked?: boolean;
  children: ReactNode;
}) {
  const styles = menu({ variant: destructive ? "destructive" : "default" });
  return (
    <div
      role={checked === undefined ? "menuitem" : "menuitemcheckbox"}
      aria-checked={checked}
      data-highlighted={highlighted ? "" : undefined}
      data-disabled={disabled ? "" : undefined}
      data-checked={checked ? "" : undefined}
      data-inset={checked === undefined ? undefined : ""}
      className={`${styles.item()} box-border w-full min-w-0`}
    >
      {checked ? (
        <span className={styles.indicator()}>
          <svg viewBox="0 0 16 16" fill="none" aria-hidden className={styles.check()}>
            <path
              d="m3.5 8.5 3 3 6-7"
              pathLength={1}
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      ) : null}
      {icon ? <Glyph name={icon} /> : null}
      <span className="min-w-0 truncate">{children}</span>
    </div>
  );
}

// Hover and keyboard focus draw the same highlighted fill: one column.
const ROW_COLS = ["default", "hover, focus", "disabled", "checked"];

/** The rows draw hover and focus apart (third cell); the matrix shows them once. */
function dropFocusColumn(rows: [string, ReactNode[]][]): [string, ReactNode[]][] {
  return rows.map(([name, cells]) => [name, cells.filter((_, i) => i !== 2)]);
}

function RowStates() {
  const cell = (node: ReactNode) => <StaticMenu>{node}</StaticMenu>;
  return (
    <div className="flex flex-col gap-2">
      <Matrix
        cols={ROW_COLS}
        rows={dropFocusColumn([
          [
            "item",
            [
              cell(<StaticRow icon="refresh">Reload</StaticRow>),
              cell(
                <StaticRow icon="refresh" highlighted>
                  Reload
                </StaticRow>,
              ),
              cell(
                <StaticRow icon="refresh" highlighted>
                  Reload
                </StaticRow>,
              ),
              cell(
                <StaticRow icon="refresh" disabled>
                  Reload
                </StaticRow>,
              ),
              cell(<StaticRow checked>Release 2</StaticRow>),
            ],
          ],
          [
            "destructive",
            [
              cell(
                <StaticRow icon="trash" destructive>
                  Delete
                </StaticRow>,
              ),
              cell(
                <StaticRow icon="trash" destructive highlighted>
                  Delete
                </StaticRow>,
              ),
              cell(
                <StaticRow icon="trash" destructive highlighted>
                  Delete
                </StaticRow>,
              ),
              cell(
                <StaticRow icon="trash" destructive disabled>
                  Delete
                </StaticRow>,
              ),
              null,
            ],
          ],
          [
            "label, rule",
            [
              cell(
                <>
                  <MenuLabel>Releases</MenuLabel>
                  <StaticRow checked={false}>Release 1</StaticRow>
                  <MenuSeparator />
                  <StaticRow checked={false}>Date range…</StaticRow>
                </>,
              ),
              cell(
                <>
                  <MenuLabel>Releases</MenuLabel>
                  <StaticRow checked={false} highlighted>
                    Release 1
                  </StaticRow>
                </>,
              ),
              cell(
                <>
                  <MenuLabel>Releases</MenuLabel>
                  <StaticRow checked={false} highlighted>
                    Release 1
                  </StaticRow>
                </>,
              ),
              cell(
                <>
                  <MenuLabel>Releases</MenuLabel>
                  <StaticRow checked={false} disabled>
                    Release 1
                  </StaticRow>
                </>,
              ),
              cell(
                <>
                  <MenuLabel>Releases</MenuLabel>
                  <StaticRow checked>Release 1</StaticRow>
                </>,
              ),
            ],
          ],
        ])}
      />
      <Cap>
        Hover and keyboard focus share the highlighted fill: drawn here with the attribute Base UI
        sets, since a pointer or key cannot be held in a story. Checked destructive: not used.
      </Cap>
    </div>
  );
}

const splitMenu = (
  <MenuItem icon="trash" destructive>
    Delete branch…
  </MenuItem>
);

/** The content of the ActivityRules "Pick…" popover, on the popover's own surface. */
function Known({ state }: { state: RuleValuesState }) {
  return (
    <div className="w-80 rounded-(--menu-radius) bg-popover p-2 text-xs shadow-(--overlay-shadow)">
      <KnownValues state={state} onPick={() => {}} />
    </div>
  );
}

function MenusWide() {
  return (
    <>
      <Cap>Row states: item, destructive, label and rule (sm, as at a compact trigger)</Cap>
      <RowStates />
      <Cap>Split button: next step, secondary, busy, disabled</Cap>
      <div className="flex flex-wrap items-center gap-4">
        <SplitButton icon="git-branch" menu={splitMenu}>
          Checkout
        </SplitButton>
        <SplitButton variant="secondary" icon="git-branch" menu={splitMenu}>
          Checkout
        </SplitButton>
        <SplitButton icon="git-branch" busy busyLabel="Checking out…" menu={splitMenu}>
          Checkout
        </SplitButton>
        <SplitButton icon="git-branch" disabled menu={splitMenu}>
          Checkout
        </SplitButton>
        <span className="inline-flex items-center gap-1.5 text-meta text-fg-muted">
          <Glyph name="check" size={14} />
          Checked out
        </span>
      </div>
      <Cap>Split button hover and focus: by pointer and keyboard (not forced)</Cap>
      <Cap>Menu: default (trigger 32 px, rows 30 px) and compact (trigger 24 px, rows 28 px)</Cap>
      <div className="flex flex-wrap items-start gap-4">
        <Menu trigger={<Button icon="more" variant="secondary" label="Default menu" />}>
          {branchRows}
        </Menu>
        <Menu
          compact
          trigger={<Button variant="secondary" compact icon="more" label="Compact menu" />}
        >
          {branchRows}
        </Menu>
        <Menu trigger={<Button variant="ghost">Release 2</Button>}>{releaseRows}</Menu>
      </div>
      <Cap>Menu open: default size (checked rows), then sm (compact trigger)</Cap>
      <div className="flex h-60 items-start gap-60">
        <Menu defaultOpen trigger={<Button variant="secondary">Release 2</Button>}>
          {releaseRows}
        </Menu>
        <Menu
          defaultOpen
          compact
          align="start"
          trigger={<Button variant="secondary" compact icon="more" label="Compact open" />}
        >
          {branchRows}
        </Menu>
      </div>
      <Cap>Tabs: selected, hover and focus by pointer and keyboard (not forced)</Cap>
      <TabsDemo />
      <Cap>Tabs: capped count</Cap>
      <TabsDemo tabs={CAPPED_TABS} initial="work" />
      <Cap>Tabs: disabled</Cap>
      <TabsDemo tabs={DISABLED_TABS} />
      <Cap>ActivityRules known values: loading, ready, empty, error</Cap>
      <div className="flex flex-col gap-4">
        <Known state={{ status: "loading" }} />
        <Known state={{ status: "ready", values: ["activity:frontend", "activity:design"] }} />
        <Known state={{ status: "ready", values: [] }} />
        <Known state={{ status: "error", error: "The server did not answer." }} />
      </div>
    </>
  );
}

function MenusNarrow() {
  return (
    <>
      <Cap>Tabs</Cap>
      <TabsDemo />
      <Cap>Compact menu open: state, destructive, long name cut</Cap>
      <div className="h-48">
        <Menu
          defaultOpen
          compact
          className="max-w-71"
          trigger={<Button variant="secondary" compact icon="more" label="Compact menu" />}
        >
          {longRows}
        </Menu>
      </div>
    </>
  );
}

export const MenusAndTabs: Story = {
  name: "Menus and tabs",
  render: () => <Family wide={<MenusWide />} narrow={<MenusNarrow />} />,
};

// ---------------------------------------------------------------- Feedback

const BAR_STATES = [
  {
    name: "Committed",
    category: "InProgress",
    color: "007acc",
    current: true,
    confirm: false,
    tooltip: "The item is in Committed",
  },
  {
    name: "Done",
    category: "Completed",
    color: "339933",
    current: false,
    confirm: true,
    tooltip: "Move #24 from Committed to Done",
  },
];

function Banners() {
  return (
    <>
      <Banner
        kind="throttled"
        title="Azure DevOps asked to slow down"
        text="Refreshing again at 14:32."
      />
      <Banner
        kind="stale"
        title="Not up to date"
        text="Last refreshed 14:20. Trying again."
        actionLabel="Retry"
      />
      <Banner
        kind="alerts"
        title="3 work items need attention"
        text=""
        snoozed={2}
        actionLabel="Show only these"
      />
      <Banner
        kind="alerts"
        resolved
        title="No work items need attention"
        text=""
        actionLabel="Show all"
      />
    </>
  );
}

function Skeletons() {
  return (
    <div className="flex flex-col gap-2 rounded-md bg-raised p-3">
      <Skeleton width="80%" height="var(--space-2)" />
      <Skeleton width="40%" height="var(--space-1\.5)" />
      <Skeleton shape="circle" width="var(--avatar-md)" height="var(--avatar-md)" />
    </div>
  );
}

/** The frame holds the fixed message in place; `timeout={0}` keeps it. */
function Toasts() {
  return (
    <div className="relative h-16 transform-gpu">
      <Toast toast={{ id: 1, message: "Moved #123 to Sprint 7" }} onUndo={() => {}} timeout={0} />
    </div>
  );
}

function FeedbackWide() {
  return (
    <>
      <Cap>Tooltip: below, at the start; centred under a segment</Cap>
      <div className="flex h-20 items-start gap-80">
        <Hint open text="Product Backlog Item 24 · Committed">
          <Button compact>#24</Button>
        </Hint>
        <Hint open align="center" text="Move #24 from Committed to Done">
          <Button compact>Done</Button>
        </Hint>
      </div>
      <Cap>Spinner: 14, 12, on a filled button</Cap>
      <div className="flex items-center gap-4">
        <Spinner label="Loading" />
        <Spinner size={12} label="Loading" />
        <span className="inline-flex rounded-md bg-primary p-2 text-primary-foreground">
          <Spinner onFill label="Loading" />
        </span>
      </div>
      <Cap>Skeleton: line and circle, on a card</Cap>
      <Skeletons />
      <Cap>Message: warning, info, danger, nothing left to fix</Cap>
      <Banners />
      <Cap>Message strips: confirm, conflict, refused</Cap>
      <StateBar id={24} states={BAR_STATES} confirming="Done" />
      <StateBar id={24} states={BAR_STATES} conflict />
      <StateBar
        id={24}
        states={BAR_STATES}
        refused="Rule Error for field Due Date."
        refusedTo="Done"
      />
      <Cap>Toast: after a move without a dialog</Cap>
      <Toasts />
    </>
  );
}

export const Feedback: Story = {
  render: () => (
    <Family
      wide={<FeedbackWide />}
      narrow={
        <>
          <Cap>Messages</Cap>
          <Banners />
          <Cap>Skeleton</Cap>
          <Skeletons />
          <Cap>Toast</Cap>
          <Toasts />
        </>
      }
    />
  ),
};

// ---------------------------------------------------------------- People

const AVATAR_SIZES: NonNullable<AvatarFaceProps["size"]>[] = ["xs", "sm", "md", "lg"];

function Avatars() {
  return (
    <div className="grid grid-cols-5 items-center justify-items-start gap-x-6 gap-y-3">
      <span />
      {["initials", "You", "nobody", "no letters"].map((c) => (
        <Cap key={c}>{c}</Cap>
      ))}
      {AVATAR_SIZES.map((size) => (
        <Fragment key={size}>
          <Cap>{size}</Cap>
          <AvatarFace size={size} name="User 3" />
          <AvatarFace size={size} name="You" />
          <AvatarFace size={size} />
          <AvatarFace size={size} name="…" />
        </Fragment>
      ))}
    </div>
  );
}

const day = (iso: string): Day => parseDay(iso) as Day;
/** A run of days off, `end` inclusive. */
const band = (
  from: string,
  to: string,
  more: Pick<OffBand, "status" | "warning"> = {},
): OffBand => ({
  start: day(from),
  end: day(to) + 1,
  range: "",
  cuts: "",
  title: "",
  from,
  to,
  ...more,
});
const CALENDAR_MONTHS = calendarMonths({
  from: day("2026-12-07"),
  to: day("2027-01-29"),
  today: day("2026-12-10"),
  bands: [
    band("2026-12-24", "2026-12-31"),
    band("2027-01-11", "2027-01-13", { warning: true }),
    band("2027-01-18", "2027-01-19", { status: "edited" }),
    band("2027-01-25", "2027-01-26", { status: "removed" }),
  ],
});

export const People: Story = {
  render: () => (
    <Family
      wide={
        <>
          <Cap>Avatar (photos: Primitives / Avatar)</Cap>
          <Avatars />
          <Cap>
            Days off: today Dec 10, off Dec 24 – 31, a problem Jan 11 – 13, not saved Jan 18 – 19,
            removed Jan 25 – 26, toggled Dec 16 and 30
          </Cap>
          <div className={cn(popover().surface(), "w-fit p-3")}>
            <DaysOffCalendar
              person="You"
              span="Dec 7 – Jan 29, all teams"
              months={CALENDAR_MONTHS}
              initialToggled={[day("2026-12-16"), day("2026-12-30")]}
            />
          </div>
        </>
      }
      narrow={
        <>
          <Cap>Avatar</Cap>
          <div className="flex items-center gap-2">
            {AVATAR_SIZES.map((size) => (
              <AvatarFace key={size} size={size} name="User 3" />
            ))}
          </div>
        </>
      }
    />
  ),
};

// ---------------------------------------------------------------- Hover cards

const HOVER_TYPE = { name: "User Story", color: "#009ccc", icon: "icon_book" };
const HOVER_STATE = { name: "Active", category: "InProgress" as const, color: "#007acc" };

/** The card `HoverPopover` and `HoverCardHost` portal, drawn in place: the same surface (no border, `--popover`, `--shadow-pop`). */
function HoverCardsDemo({ width }: { width: number }) {
  return (
    <>
      <Cap>Work item card</Cap>
      <PopoverCard width={width}>
        <WorkItemHoverCard
          id={24}
          type={HOVER_TYPE}
          state={HOVER_STATE}
          title="Pay with a saved card"
          assignee={{ name: "User 2" }}
          rows={[
            { k: "State", v: "Active" },
            { k: "Sprint", v: "Iteration 2" },
            { k: "Effort", v: "5 pts", tone: "red" },
          ]}
          onOpen={() => {}}
        />
      </PopoverCard>
    </>
  );
}

export const HoverCards: Story = {
  name: "Hover cards",
  render: () => (
    <Family wide={<HoverCardsDemo width={400} />} narrow={<HoverCardsDemo width={284} />} />
  ),
};

// ---------------------------------------------------------------- Spacing and type

const TYPE_ORDER = [
  "page",
  "heading",
  "group",
  "title",
  "body",
  "meta",
  "caption",
  "id",
  "badge",
  "badge-sm",
];

/** Tailwind needs whole class names in the source, so each step is listed here. */
const TYPE_CLASS: Record<string, string> = {
  page: "font-display text-page font-semibold",
  heading: "font-display text-heading font-semibold",
  group: "text-group font-semibold",
  title: "text-title font-medium",
  body: "text-body",
  meta: "text-meta",
  caption: "text-caption font-semibold tracking-wide text-fg-muted uppercase",
  id: "font-mono text-id font-medium",
  badge: "text-badge font-medium",
  "badge-sm": "text-badge-sm font-medium",
};
const TYPE_SAMPLE: Record<string, string> = {
  page: "Update the release checklist",
  heading: "Move 3 work items?",
  group: "Sprint 3",
  title: "Fix the sign-in redirect",
  body: "Review with User 2",
  meta: "Task · Active · You",
  caption: "Linked work",
  id: "#1042 · !124",
  badge: "Active",
  "badge-sm": "Mon 15 · US",
};

const SPACE_WIDTH: Record<string, string> = {
  "space-0.5": "w-0.5",
  "space-1": "w-1",
  "space-1.5": "w-1.5",
  "space-2": "w-2",
  "space-3": "w-3",
  "space-4": "w-4",
  "space-6": "w-6",
};

const RADIUS_CLASS: Record<string, string> = {
  "radius-2xs": "rounded-2xs",
  "radius-xs": "rounded-xs",
  "radius-sm": "rounded-sm",
  "radius-md": "rounded-md",
  "radius-lg": "rounded-lg",
  "radius-full": "rounded-full",
};

function SpacingWide() {
  return (
    <>
      <div className="grid grid-cols-[auto_auto_1fr] items-baseline gap-x-4 gap-y-3">
        {TYPE_ORDER.map((name) => {
          const t = TYPE.find((x) => x.name === name);
          return (
            <Row
              key={name}
              name={name}
              cells={[
                <Cap key="m">
                  {t?.size.replace("px", "")}/{t?.line.replace("px", "")} · {t?.weight}
                </Cap>,
                <span key="s" className={TYPE_CLASS[name]}>
                  {TYPE_SAMPLE[name]}
                </span>,
              ]}
            />
          );
        })}
      </div>
      <div className="flex items-end gap-4">
        {SPACING.filter((s) => SPACE_WIDTH[s.name]).map((s) => (
          <div key={s.name} className="flex flex-col gap-1.5">
            <span className={`block h-5 rounded-2xs bg-brand ${SPACE_WIDTH[s.name]}`} />
            <Cap>{s.name.replace("space-", "")}</Cap>
            <Cap>{s.value}</Cap>
          </div>
        ))}
      </div>
      <Cap>
        {SPACING.filter((s) => /^(panel-pad|section-gap|row-gap)$/.test(s.name))
          .map((s) => s.name)
          .join(" · ")}
        : see the 300 px strip
      </Cap>
      <div className="flex flex-wrap items-end gap-4">
        {RADIUS.map((r) => (
          <div key={r.name} className="flex flex-col gap-1.5">
            <span className={`block size-10 bg-raised-hover ${RADIUS_CLASS[r.name]}`} />
            <Cap>{r.name.replace("radius-", "")}</Cap>
            <Cap>{r.value}</Cap>
          </div>
        ))}
      </div>
    </>
  );
}

function SpacingNarrow() {
  // The sidebar's own values: the padding, the section gap and the row gap are the tokens themselves.
  return (
    <>
      <div className="flex flex-col gap-(--section-gap) bg-success-soft p-(--panel-pad)">
        <div className="flex flex-col gap-(--row-gap) bg-warning-soft">
          <Group>Sprint 3</Group>
          <Card title="Update the release checklist">
            <Sub>#1042 · Task · You</Sub>
          </Card>
          <Card title="Fix the sign-in redirect">
            <Sub>#1043 · Bug · User 2</Sub>
          </Card>
        </div>
      </div>
      <Cap>Gaps tinted</Cap>
    </>
  );
}

export const SpacingAndType: Story = {
  name: "Spacing and type",
  render: () => <Family wide={<SpacingWide />} narrow={<SpacingNarrow />} />,
};
