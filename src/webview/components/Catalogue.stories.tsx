import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { Badge, type BadgeTone } from "./Badge/Badge.tsx";
import { Button } from "./Button/Button.tsx";
import { Chip } from "./Chip/Chip.tsx";
import { CheckboxField, RadioField, SwitchField } from "./Field/ChoiceFields.tsx";
import { Field } from "./Field/Field.tsx";
import { FilterChip } from "./FilterChip/FilterChip.tsx";
import { CoverageBadge } from "./CoverageBadge/CoverageBadge.tsx";
import { Marker } from "./Marker/Marker.tsx";
import { MetaBadge } from "./MetaBadge/MetaBadge.tsx";
import { PlanBadge } from "./PlanBadge/PlanBadge.tsx";
import { RefBadge } from "./RefBadge/RefBadge.tsx";
import { ScopeToggle, type ScopeValue } from "./ScopeToggle/ScopeToggle.tsx";
import { Select } from "./Select/Select.tsx";
import { StateMarker } from "./StateMarker/StateMarker.tsx";
import { SnoozedChip } from "./SnoozedChip/SnoozedChip.tsx";
import { SprintChip } from "./SprintChip/SprintChip.tsx";
import { TeamBadge } from "./TeamBadge/TeamBadge.tsx";
import { DateField } from "./TextField/DateField.tsx";
import { NumberField, SearchField, TextareaField, TextField } from "./TextField/TextField.tsx";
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
      <div className="flex min-w-0 flex-col gap-2">
        <Cap>700 px</Cap>
        <div className="flex w-175 flex-col gap-4 rounded-xs border border-dashed border-hairline p-4">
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
      className="grid items-center justify-items-start gap-x-2 gap-y-2"
      style={{ gridTemplateColumns: `6rem repeat(${cols.length}, minmax(0, 1fr))` }}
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
      <Cap>{name}</Cap>
      {cells.map((c, i) => (
        <span key={i} className="inline-flex w-full min-w-0 items-center gap-1">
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
  const withIcon = (name: string, variant: "ghost", compact: boolean): [string, ReactNode[]] => [
    name,
    [
      <Button key="d" variant={variant} compact={compact} icon="plus">
        Add
      </Button>,
      <Button key="f" variant={variant} compact={compact} icon="plus" focused>
        Add
      </Button>,
      <Button key="x" variant={variant} compact={compact} icon="plus" disabled>
        Add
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

// ---------------------------------------------------------------- Forms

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
              null,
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
