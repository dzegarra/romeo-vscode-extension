import type { Meta, StoryObj } from "@storybook/react-vite";
import type { CSSProperties, ReactNode } from "react";
import { useState } from "react";
import { Theme } from "../../../../design/bundle/Theme.tsx";
import { teamColour } from "../../../core/cards/teamInitials.ts";
import { IRIS_SECTIONS } from "../../timeline/fixtures.ts";
import { Avatar, hueOf } from "../Avatar/Avatar.tsx";
import { Button } from "../Button/Button.tsx";
import { LoadMeter, type LoadMeterModel } from "../LoadMeter/LoadMeter.tsx";
import { Progress } from "../Progress/Progress.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import { Badge } from "../TimelineRow/parts.tsx";
import { GroupHeader } from "./GroupHeader.tsx";
import { RowLabel } from "./RowLabel.tsx";
import { SectionHeader } from "./SectionHeader.tsx";

/**
 * 058 role 3, TEMPORARY: every board's section headers, group headers and row labels in the new
 * shells, for the owner's approval before any board moves onto them. The lanes are left empty
 * except for the header widgets: bars are role 4.
 */
const meta = {
  title: "Board/Preview",
  parameters: { boardsUI: { hidden: true }, layout: "padded" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const W = 700;
const LABEL_W = 320;
const TEAM_COL = 140;
const DAYS_W = 900;
const SPRINT_W = 180;
const METER_W = 168;

const personColour = (name: string) => `hsl(${String(hueOf(name))} 55% 45%)`;
const teamVar = (name: string) => `var(--team-${String(teamColour(name))})`;

/** A board's frame: the label column's width and the days' width, scrolling both ways. */
function Frame({ height, children }: { height: number; children: ReactNode }) {
  return (
    <div
      className="overflow-auto border border-hairline bg-[var(--page,var(--bg))]"
      style={
        {
          width: W,
          maxHeight: height,
          "--label-width": `${String(LABEL_W)}px`,
          "--section-col": `${String(TEAM_COL)}px`,
        } as CSSProperties
      }
    >
      <div style={{ width: LABEL_W + DAYS_W }}>{children}</div>
    </div>
  );
}

/** One row of the board: its label and its (empty) days, a hairline above. */
function Row({ label, lane }: { label: ReactNode; lane?: ReactNode }) {
  return (
    <div className="flex border-t border-hairline">
      {label}
      <div className="relative flex flex-auto items-center">{lane}</div>
    </div>
  );
}

/** Load meters, one per sprint, as the Capacity planner draws them over the days. */
function Meters({ loads, size }: { loads: LoadMeterModel[]; size?: "thin" | "thick" }) {
  return (
    <div className="flex items-center">
      {loads.map((m, i) => (
        <div key={i} className="flex-none px-1.5" style={{ width: SPRINT_W }}>
          <div style={{ width: METER_W }}>
            <LoadMeter model={{ ...m, width: METER_W }} size={size} />
          </div>
        </div>
      ))}
    </div>
  );
}

const LOADS: LoadMeterModel[] = [
  { planned: 6, done: 2, inProgress: 2, capacity: 8 },
  { planned: 11.5, capacity: 8 },
  { planned: 4, capacity: 8 },
];

/** The Capacity planner's column: the section cell and the row labels share the label column. */
const columnVars = {
  "--label-width": `${String(LABEL_W - TEAM_COL)}px`,
} as CSSProperties;

/** The team's sprints in its first row, one start each, as By team draws them. */
function SprintStarts() {
  return (
    <div className="flex items-center">
      {["Sprint 41 · Nov 2–13", "Sprint 42 · Nov 16–27", "Sprint 43 · Nov 30–Dec 11"].map((t) => (
        <span
          key={t}
          className="flex-none truncate border-l border-hairline-strong px-1.5 text-caption text-fg-muted"
          style={{ width: SPRINT_W }}
        >
          {t}
        </span>
      ))}
    </div>
  );
}

/** A fold that works in the preview. */
function useFold(start = true) {
  const [open, setOpen] = useState(start);
  return { open, onToggle: () => setOpen((o) => !o) };
}

function Board({ name, height, children }: { name: string; height: number; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="m-0 text-heading font-semibold">{name}</h2>
      <div className="flex flex-col gap-2">
        {(["dark", "light"] as const).map((theme) => (
          <div key={theme} className="flex flex-col gap-1">
            <span className="text-caption text-fg-subtle">{theme}</span>
            <Theme theme={theme}>
              <Frame height={height}>{children}</Frame>
            </Theme>
          </div>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- Sprint timeline, Whole team

/** The Sprint timeline's column: wider labels than the Capacity planner's (item titles). */
const TIMELINE_COL = 140;
const TIMELINE_LABEL_W = 260;
const timelineColumn = {
  "--section-col": `${String(TIMELINE_COL)}px`,
  "--label-width": `${String(TIMELINE_LABEL_W)}px`,
} as CSSProperties;

function SprintTimeline() {
  const iris = useFold();
  const planned = useFold();
  const [section] = IRIS_SECTIONS;
  if (!section) return null;
  return (
    <>
      <SectionHeader
        placement="column"
        title="Iris Mendel"
        colour={personColour("Iris Mendel")}
        fold={iris}
        lead={<Avatar name="Iris Mendel" size="md" card={false} />}
        meta="3 open · 1 done"
        style={timelineColumn}
        laneLabel="Frontend, Platform"
        lane={
          <span className="flex h-full items-center px-2 text-meta text-fg-muted">
            1 needs you · 3 PRs wait for Iris's review
          </span>
        }
      >
        {iris.open && (
          <>
            <GroupHeader title={section.title} count={section.summary} fold={planned} />
            {planned.open &&
              section.rows.map((r) => (
                <Row
                  key={r.id}
                  label={
                    <RowLabel
                      density="normal"
                      lead={
                        <Badge info={r.label.ref} title={r.label.title} onOpenItem={undefined} />
                      }
                      title={r.label.title}
                      lines={r.label.meta ? [r.label.meta] : []}
                      {...(r.expandable
                        ? { fold: { open: r.expanded ?? false, onToggle: () => undefined } }
                        : { foldSpace: true })}
                    />
                  }
                />
              ))}
            <GroupHeader
              title="Done"
              count="1 item"
              fold={{ open: false, onToggle: () => undefined }}
            />
          </>
        )}
      </SectionHeader>
      <SectionHeader
        placement="column"
        title="Tom Reyes"
        colour={personColour("Tom Reyes")}
        fold={{ open: false, onToggle: () => undefined }}
        lead={<Avatar name="Tom Reyes" size="md" card={false} />}
        meta="1 open"
        style={timelineColumn}
        laneLabel="Platform"
        lane={
          <span className="flex h-full items-center px-2 text-meta text-fg-muted">1 asleep</span>
        }
      />
    </>
  );
}

/** The same rows in compact density. */
function SprintTimelineCompact() {
  const [section] = IRIS_SECTIONS;
  if (!section) return null;
  return (
    <>
      <GroupHeader title={section.title} count={section.summary} fold={useFold()} />
      {section.rows.map((r) => (
        <Row
          key={r.id}
          label={
            <RowLabel
              density="compact"
              style={{ height: "var(--row)" }}
              lead={<Badge info={r.label.ref} title={r.label.title} onOpenItem={undefined} />}
              title={r.label.title}
              lines={r.label.meta ? [r.label.meta] : []}
              {...(r.expandable
                ? { fold: { open: r.expanded ?? false, onToggle: () => undefined } }
                : { foldSpace: true })}
            />
          }
        />
      ))}
    </>
  );
}

// ---------------------------------------------------------------- Release planner

/** The cards' area of a team in the Release planner (cards are role 5): its height only. */
const CARDS_H = "calc(var(--space-6) * 4)";

function ReleasePlanner() {
  const alpha = useFold();
  return (
    <>
      {[
        { name: "Team Alpha", fold: alpha, pct: 53 },
        { name: "Team Beta", fold: { open: false, onToggle: () => undefined }, pct: 20 },
      ].map((t) => (
        <SectionHeader
          key={t.name}
          placement="column"
          title={t.name}
          colour={teamVar(t.name)}
          fold={t.fold}
          lead={<TeamBadge name={t.name} />}
          style={columnVars}
          meta={
            <span className="flex flex-col gap-1 whitespace-nowrap">
              <span>
                <b className="font-mono font-medium text-fg">317</b> Items ·{" "}
                <b className="font-mono font-medium text-danger">55</b> Bugs
              </span>
              <span>
                <b className="font-mono font-medium text-fg">1,056</b> days
              </span>
              <span className="w-24">
                <Progress done={t.pct} inProgress={10} total={100} />
              </span>
              <span>{t.pct}% done</span>
            </span>
          }
          laneLabel="Sprints 14 to 19"
          lane={
            t.fold.open ? null : (
              <span className="flex h-full items-center px-2 text-meta text-fg-subtle">
                folded: the cards as pills
              </span>
            )
          }
        >
          {t.fold.open && (
            <div className="flex border-t border-hairline">
              <div
                className="flex flex-auto items-center px-2 text-meta text-fg-subtle"
                style={{ minHeight: CARDS_H }}
              >
                the team's cards (role 5)
              </div>
            </div>
          )}
        </SectionHeader>
      ))}
    </>
  );
}

// ---------------------------------------------------------------- Capacity planner, By team

function ByTeam() {
  const team = useFold();
  const dev = useFold();
  return (
    <SectionHeader
      placement="column"
      title="Team Alpha"
      fold={team}
      colour={teamVar("Team Alpha")}
      lead={<TeamBadge name="Team Alpha" />}
      meta="3 people"
      style={columnVars}
      laneLabel="Team sprints"
      lane={<SprintStarts />}
    >
      {team.open && (
        <>
          <GroupHeader title="Development" count="2" fold={dev} lane={<Meters loads={LOADS} />} />
          {dev.open &&
            ["User 2", "User 3"].map((n) => (
              <Row
                key={n}
                label={
                  <RowLabel
                    strong
                    lead={<Avatar name={n} size="sm" card={false} />}
                    title={n}
                    lines={[
                      "Frontend · 100%",
                      <span key="t" className="flex gap-1">
                        <TeamBadge name="Team Alpha" size="sm" />
                      </span>,
                    ]}
                  />
                }
                lane={<Meters loads={LOADS} />}
              />
            ))}
          <GroupHeader
            title="No activity"
            count="1"
            tone="warning"
            actions={
              <Button compact onClick={() => undefined}>
                Set activities…
              </Button>
            }
          />
        </>
      )}
    </SectionHeader>
  );
}

// ---------------------------------------------------------------- Capacity planner, By person

function ByPerson() {
  const you = useFold();
  const dev = useFold();
  return (
    <>
      <SectionHeader
        placement="column"
        title="User 2"
        colour={personColour("User 2")}
        fold={you}
        lead={<Avatar name="User 2" size="md" card={false} />}
        meta="2 teams"
        style={columnVars}
        laneLabel="All teams"
        lane={<Meters loads={LOADS} size="thick" />}
      >
        {you.open && (
          <>
            <GroupHeader title="Development" count="2" fold={dev} lane={<Meters loads={LOADS} />} />
            {dev.open &&
              ["Team Alpha", "Team Beta"].map((t) => (
                <Row
                  key={t}
                  label={
                    <RowLabel
                      strong
                      lead={<TeamBadge name={t} />}
                      title={t}
                      lines={["8 h a day"]}
                    />
                  }
                  lane={<Meters loads={LOADS} />}
                />
              ))}
          </>
        )}
      </SectionHeader>
      <SectionHeader
        placement="column"
        title="User 3"
        colour={personColour("User 3")}
        fold={{ open: false, onToggle: () => undefined }}
        lead={<Avatar name="User 3" size="md" card={false} />}
        meta="1 team"
        style={columnVars}
        laneLabel="All teams"
        lane={<Meters loads={LOADS.slice(1)} size="thick" />}
      />
    </>
  );
}

// ---------------------------------------------------------------- Capacity planner, Members capacity

const DAY_W = 26;
const DAYS = [7, 8, 8, 9, 0, 0, 8, 6, 8, 10, 8, 0, 0, 8, 8, 4, 8, 8, 0, 0, 8, 8, 8, 8, 7];

/** The person's day bars (a mock: the real ones are role 4): one bar per day against 8 h. */
function DayBars() {
  return (
    <div className="flex h-full items-end px-1 pb-1">
      {DAYS.map((h, i) => (
        <div key={i} className="flex flex-none justify-center" style={{ width: DAY_W }}>
          <div
            className={h > 8 ? "rounded-2xs bg-danger" : "rounded-2xs bg-fg-subtle"}
            style={{ width: DAY_W - 8, height: h * 4 }}
          />
        </div>
      ))}
    </div>
  );
}

function MembersCapacity() {
  const user2 = useFold();
  return (
    <>
      {[
        { name: "User 2", fold: user2, over: 2 },
        { name: "User 3", fold: { open: false, onToggle: () => undefined }, over: 0 },
      ].map((p) => (
        <SectionHeader
          key={p.name}
          placement="column"
          title={p.name}
          colour={personColour(p.name)}
          fold={p.fold}
          style={
            {
              ...columnVars,
              "--section-lane-h": "calc(var(--space-6) * 2 + var(--space-3))",
            } as CSSProperties
          }
          lead={<Avatar name={p.name} size="md" card={false} />}
          meta={
            <span className="flex items-center gap-1">
              <TeamBadge name="Team Alpha" size="sm" />
              <TeamBadge name="Team Beta" size="sm" />
              {p.over > 0 && <span className="text-danger">▲ {p.over}</span>}
            </span>
          }
          laneLabel={
            <span className="flex w-full items-center justify-between">
              8 h a day
              <Button variant="icon" compact label="Days off…" onClick={() => undefined}>
                <span aria-hidden="true">🏖️</span>
              </Button>
            </span>
          }
          lane={<DayBars />}
        >
          {p.fold.open &&
            ["Team Alpha", "Team Beta"].map((t) => (
              <Row
                key={t}
                label={
                  <RowLabel
                    density="compact"
                    style={{ minHeight: "calc(var(--space-6) + var(--space-1\\.5))" }}
                    title={<TeamBadge name={t} />}
                    lines={["Team days off: None"]}
                  />
                }
              />
            ))}
        </SectionHeader>
      ))}
    </>
  );
}

/** Role 3: every board's parts in the shells. */
export const HeadersAndLabels: Story = {
  render: () => (
    <div className="flex flex-col gap-8">
      <Board name="Sprint timeline › Whole team (normal density)" height={640}>
        <SprintTimeline />
      </Board>
      <Board name="Sprint timeline (compact density)" height={640}>
        <SprintTimelineCompact />
      </Board>
      <Board name="Release planner" height={640}>
        <ReleasePlanner />
      </Board>
      <Board name="Capacity planner › By team" height={640}>
        <ByTeam />
      </Board>
      <Board name="Capacity planner › By person" height={640}>
        <ByPerson />
      </Board>
      <Board name="Capacity planner › Members capacity" height={640}>
        <MembersCapacity />
      </Board>
    </div>
  ),
};
