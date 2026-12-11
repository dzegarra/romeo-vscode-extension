import {
  useCallback,
  useId,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import type { Cadence } from "../../../core/planner/cadences.ts";
import { dayToIso, type Day } from "../../../core/planner/dates.ts";
import type { LeaveEdit } from "../../../core/planner/people/participation.ts";
import type { PeriodEdit } from "../../../core/planner/people/sharedSplit.ts";
import { dayX, LABEL_W } from "../../../core/planner/geometry.ts";
import { useTeamPaint } from "../../teamPalette.tsx";
import { Avatar } from "../Avatar/Avatar.tsx";
import { Button } from "../Button/Button.tsx";
import { parseEstimate } from "../EstimateCard/EstimateCard.tsx";
import { Glyph } from "../icons.tsx";
import { NowLine } from "../PlannerAxis/NowLine.tsx";
import { PlannerAxis } from "../PlannerAxis/PlannerAxis.tsx";
import { HoverPopover } from "../Popover/Popover.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import { Hint } from "../Tooltip/Hint.tsx";
import { ViewState } from "../ViewState/ViewState.tsx";
import { cx } from "../cx.ts";
import {
  selectionOf,
  type GetBox,
  type HourBlock,
  type PersonRow,
  type Selection,
  type TeamPart,
  type SharedModel,
} from "./model.ts";
import s from "./SharedCapacity.module.css";

/** Pixels of height per hour per day, and the tallest block (the row is 52 px). */
const H_PER_HOUR = 3.5;
const H_MAX = 40;
const PX_PER_WEEK = 80;
/** Narrower than this, a hole shows only its glyph. */
const HOLE_TEXT_MIN = 110;

export interface SharedCapacityProps {
  /** `ready` draws `model`; the other states are the screen's own (reading, nobody to plan, error). */
  state?: "ready" | "reading" | "empty" | "error";
  model?: SharedModel;
  /** The error's text ("Team B · Iteration 14: 503. Nothing was changed."). */
  error?: string;
  onRetry?: () => void;
  /** The people shown open at first (stories). */
  initialOpen?: readonly string[];
  /** A selection and its editor shown at first (stories): the person and the two days. */
  initialSelection?: { personId: string; from: Day; to: Day };
  /** Save or Remove in the editor: a period to add, change or remove (nothing is written; the screen keeps it until Apply). */
  onSave?: (personId: string, edit: PeriodEdit) => void;
  /** Days-off rows of an opened person (T012): drawn under its sprint rows. */
  renderDaysOff?: (
    person: PersonRow,
    board: { x: (day: Day) => number; width: number },
  ) => ReactNode;
  /** Leave on a team's row: the person stops taking part in the team from a sprint on (045/FR-018). */
  onLeave?: (edit: LeaveEdit) => void;
  /** A click on a days-off band (T012 opens the person and its ranges). */
  onOpenDaysOff?: (personId: string) => void;
}

/** "Team A · 2 weeks": the team names and the length of the cadence's first sprint. */
function cadenceText(cadence: Cadence): string {
  const first = cadence.sprints[0];
  const weeks = first ? Math.max(1, Math.round((first.end - first.start + 1) / 7)) : undefined;
  const length = weeks === undefined ? "" : ` · ${String(weeks)} ${weeks === 1 ? "week" : "weeks"}`;
  return `${cadence.teams.join(", ")}${length}`;
}

const hText = (h: number): string => String(Math.round(h * 10) / 10);

/** A part of a block's strip, or a team's sprint: the team's colour as `--t`. */
function teamStyle(paint: { colour: number; override?: string }): CSSProperties {
  return { ["--t" as string]: paint.override ?? `var(--team-${String(paint.colour)})` };
}

function StripPart({ team, hours }: { team: string; hours: number }) {
  const style = { ...teamStyle(useTeamPaint(team)), flex: hours } as CSSProperties;
  return <i className={s.part} style={style} />;
}

function Block({ block, x, small }: { block: HourBlock; x: (d: Day) => number; small?: boolean }) {
  const height = Math.min(H_MAX, block.hours * H_PER_HOUR * (small ? 0.5 : 1));
  const style = {
    left: x(block.start),
    width: x(block.end) - x(block.start),
    ["--h" as string]: `${String(height)}px`,
  } as CSSProperties;
  return (
    <>
      <b className={cx(s.bk, s[block.status], small && s.sm)} style={style} title={block.title}>
        <u>
          {hText(block.hours)}
          {block.status === "proposed" && !small ? " proposed" : ""}
        </u>
      </b>
      {block.strip.length > 0 && !small && (
        <span
          className={s.strip}
          style={{ left: x(block.start) + 2, width: x(block.end) - x(block.start) - 4 }}
        >
          {block.strip.map((p) => (
            <StripPart key={p.team} {...p} />
          ))}
        </span>
      )}
    </>
  );
}

function Gets({ team, box, x }: { team: string; box: GetBox; x: (d: Day) => number }) {
  const style = {
    ...teamStyle(useTeamPaint(team)),
    left: x(box.start) + 2,
    width: x(box.end) - x(box.start) - 4,
  } as CSSProperties;
  const body = (
    <span
      className={cx(s.wv, box.avg && s.avg)}
      style={style}
      tabIndex={box.avg ? 0 : undefined}
      title={box.avg ? undefined : box.title}
    >
      {hText(box.hours)}
      {box.avg ? " avg" : ""}
    </span>
  );
  return box.avg ? <Hint text={box.title}>{body}</Hint> : body;
}

interface Drag {
  personId: string;
  /** A day of the edge that stays; the other follows the pointer. */
  anchor: Day;
  day: Day;
}

interface Editing {
  personId: string;
  selection: Selection;
  /** Typed hours by activity key (text, so an empty field stays empty). */
  values: Record<string, string>;
}

/**
 * The Members capacity view (045/FR-001–FR-007, FR-015, FR-016, FR-020): one sprint ruler per team cadence, people as
 * rows of hour blocks under the sprints, a row opened per activity and per team sprint, holes, days off. A click on a
 * sprint cell or a drag across sprints selects them (the edges snap to the person's teams' sprints) and opens a small
 * editor with one field per activity. Draws what `buildSharedModel` made; edits go out through `onSave`.
 */
export function SharedCapacity({
  state = "ready",
  model,
  error,
  onRetry,
  initialOpen = [],
  initialSelection,
  onSave,
  onLeave,
  renderDaysOff,
  onOpenDaysOff,
}: SharedCapacityProps) {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(initialOpen));
  const [drag, setDrag] = useState<Drag | undefined>();
  const [editing, setEditing] = useState<Editing | undefined>(() => {
    const person = model?.people.find((p) => p.id === initialSelection?.personId);
    if (!model || !person || !initialSelection) return undefined;
    const selection = selectionOf(person.snap, initialSelection.from, initialSelection.to);
    return selection && { personId: person.id, selection, values: valuesAt(person, selection) };
  });

  const x = useCallback(
    (day: Day): number => (model ? dayX(day, model.from, PX_PER_WEEK) : 0),
    [model],
  );
  if (state === "reading")
    return (
      <div className={s.state}>
        <ViewState kind="loading" loadingLabel="Reading capacities…" />
      </div>
    );
  if (state === "empty" || (state === "ready" && model && model.people.length === 0))
    return (
      <div className={s.state}>
        <ViewState
          kind="noTeam"
          title="Nobody to plan here yet"
          text="The planner's teams have no members or capacity in this release."
        />
      </div>
    );
  if (state === "error" || !model)
    return (
      <div className={s.state}>
        <ViewState
          kind="error"
          title="Couldn't read the capacities"
          text={error ?? "Nothing was changed."}
          actions={onRetry ? [{ label: "Retry", variant: "primary" }] : []}
          onAction={() => onRetry?.()}
        />
      </div>
    );

  const daysW = x(model.to + 1);
  const dayAt = (el: HTMLElement, clientX: number): Day => {
    const box = el.getBoundingClientRect();
    return Math.floor(model.from + ((clientX - box.left) * 7) / PX_PER_WEEK);
  };
  const toggle = (id: string): void =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const select = (person: PersonRow, a: Day, b: Day): Selection | undefined =>
    selectionOf(person.snap, a, b, model.today);

  /** The press on a sprint cell starts a selection; on an edge handle (`anchor`: the edge that stays), a resize. */
  const press = (e: PointerEvent<HTMLElement>, person: PersonRow, anchor?: Day): void => {
    const dy = e.currentTarget.closest<HTMLElement>("[data-dy]");
    if (e.button !== 0 || !dy) return;
    if (anchor === undefined && (e.target as HTMLElement).closest("[data-keep]")) return;
    e.stopPropagation();
    dy.setPointerCapture(e.pointerId);
    const day = dayAt(dy, e.clientX);
    setEditing(undefined);
    setDrag({ personId: person.id, anchor: anchor ?? day, day });
  };
  const move = (e: PointerEvent<HTMLElement>): void => {
    if (drag) setDrag({ ...drag, day: dayAt(e.currentTarget, e.clientX) });
  };
  const release = (person: PersonRow): void => {
    if (!drag) return;
    const selection = select(person, drag.anchor, drag.day);
    setDrag(undefined);
    if (selection)
      setEditing({ personId: person.id, selection, values: valuesAt(person, selection) });
  };
  const dragging = (person: PersonRow): Selection | undefined =>
    drag?.personId === person.id ? select(person, drag.anchor, drag.day) : undefined;

  const save = (): void => {
    if (!editing) return;
    const hours: Record<string, number> = {};
    for (const [key, text] of Object.entries(editing.values)) {
      const parsed = parseEstimate(text);
      if (parsed.ok && parsed.value !== undefined) hours[key] = parsed.value;
    }
    const person = model.people.find((p) => p.id === editing.personId);
    const existing = person && periodStartingAt(person, editing.selection);
    const end = dayToIso(editing.selection.end);
    onSave?.(
      editing.personId,
      existing
        ? { kind: "change", start: dayToIso(existing.start), end, hours }
        : { kind: "add", start: dayToIso(editing.selection.start), end, hours },
    );
    setEditing(undefined);
  };
  const remove = (): void => {
    if (!editing) return;
    const person = model.people.find((p) => p.id === editing.personId);
    const existing = person && periodStartingAt(person, editing.selection);
    if (existing) onSave?.(editing.personId, { kind: "remove", start: dayToIso(existing.start) });
    setEditing(undefined);
  };

  const rootStyle = {
    ["--label-width" as string]: `${String(LABEL_W)}px`,
    ["--days-width" as string]: `${String(daysW)}px`,
  };
  const todayX = x(model.today + 0.5);
  const pastW = Math.max(0, x(model.today));

  return (
    <div className={s.root} style={rootStyle}>
      <div className={s.legend} aria-label="Legend">
        <span>
          <i className={cx(s.key, s.ado)} />
          In Azure DevOps
        </span>
        <span>
          <i className={cx(s.key, s.proposed)} />
          Proposed
        </span>
        <span>
          <i className={cx(s.key, s.edited)} />
          Edited, not applied
        </span>
        <span>
          <i className={cx(s.key, s.holeKey)} />
          No hours planned
        </span>
        <span>
          <i className={cx(s.key, s.offKey)} />
          Days off
        </span>
        <span>
          <i className={cx(s.key, s.stripKey)} />
          Team parts
        </span>
        <span className={s.sub}>bar height = hours per day, all activities</span>
      </div>
      <div className={s.board}>
        <div className={s.axis}>
          <PlannerAxis
            cadences={model.cadences}
            releaseStart={model.from}
            releaseEnd={model.to}
            pxPerWeek={PX_PER_WEEK}
            today={model.today}
            cadenceText={cadenceText}
            clearToday
          />
        </div>
        <div className={s.rows}>
          <div className={s.over} aria-hidden>
            {pastW > 0 && <span className={s.past} style={{ width: pastW }} />}
            <NowLine x={todayX} overCards />
            {model.releaseEnd < model.to && (
              <span className={s.rel} style={{ left: x(model.releaseEnd + 1) }}>
                <em>{model.releaseName} ends</em>
              </span>
            )}
          </div>
          {model.people.map((person) => {
            const isOpen = open.has(person.id);
            const live =
              dragging(person) ?? (editing?.personId === person.id ? editing.selection : undefined);
            return (
              <div key={person.id} className={cx(s.person, isOpen && s.opened)}>
                <div className={s.row}>
                  <div className={s.lb}>
                    <button
                      type="button"
                      className={s.who}
                      aria-expanded={isOpen}
                      aria-label={`${person.name}: ${isOpen ? "hide" : "show"} activities`}
                      onClick={() => toggle(person.id)}
                    >
                      <Avatar name={person.name} size="md" card={false} />
                      <span className={s.name}>
                        {person.name}
                        <small>{person.sub}</small>
                      </span>
                    </button>
                    <span className={s.teams}>
                      {person.teams.map((t) => (
                        <TeamBadge key={t} name={t} />
                      ))}
                      <Glyph name={isOpen ? "chevron-down" : "chevron-right"} />
                    </span>
                  </div>
                  <div
                    className={s.dy}
                    role="group"
                    data-dy
                    aria-label={`${person.name}: hours per day`}
                    onPointerDown={(e) => press(e, person)}
                    onPointerMove={move}
                    onPointerUp={() => release(person)}
                    onPointerCancel={() => setDrag(undefined)}
                  >
                    {person.blocks.map((b) => (
                      <Block key={`${String(b.start)}`} block={b} x={x} />
                    ))}
                    {person.off.map((o) => (
                      <OffBandView
                        key={o.start}
                        band={o}
                        x={x}
                        onOpen={() => {
                          setOpen((cur) => new Set(cur).add(person.id));
                          onOpenDaysOff?.(person.id);
                        }}
                      />
                    ))}
                    {person.holes.map((h) => {
                      const w = x(h.end) - x(h.start);
                      // Under a proposal its label is the one line of the band: the hole is a glyph, the text its tooltip.
                      const glyphOnly =
                        w < HOLE_TEXT_MIN ||
                        person.blocks.some(
                          (b) => b.status === "proposed" && b.start < h.end && b.end > h.start,
                        );
                      return (
                        <span
                          key={h.start}
                          className={cx(s.hole, glyphOnly && s.holeGlyph)}
                          style={{ left: x(h.start), width: w }}
                          title={h.text}
                        >
                          {"⚠"}
                          {!glyphOnly && <span className={s.holeText}>{h.text}</span>}
                        </span>
                      );
                    })}
                    {live && (
                      <span
                        className={s.sel}
                        style={{ left: x(live.start), width: x(live.end + 1) - x(live.start) }}
                      >
                        {!drag && editing?.personId === person.id && (
                          <>
                            <i
                              data-keep
                              className={cx(s.hd, s.hl)}
                              aria-hidden
                              onPointerDown={(e) => press(e, person, live.end)}
                            />
                            <i
                              data-keep
                              className={cx(s.hd, s.hr)}
                              aria-hidden
                              onPointerDown={(e) => press(e, person, live.start)}
                            />
                          </>
                        )}
                      </span>
                    )}
                    {editing?.personId === person.id && !drag && (
                      <Editor
                        person={person}
                        editing={editing}
                        activities={model.activities}
                        left={Math.min(
                          Math.max(0, x(editing.selection.start)),
                          Math.max(0, daysW - 340),
                        )}
                        onChange={(values) => setEditing({ ...editing, values })}
                        onCancel={() => setEditing(undefined)}
                        onSave={save}
                        onRemove={remove}
                      />
                    )}
                  </div>
                </div>
                {isOpen && (
                  <>
                    {person.activities.map((a) => (
                      <div key={a.key} className={cx(s.row, s.sub1)}>
                        <div className={cx(s.lb, s.subLb)}>{a.label}</div>
                        <div className={s.dy}>
                          {a.blocks.map((b) => (
                            <Block key={`${String(b.start)}`} block={b} x={x} small />
                          ))}
                        </div>
                      </div>
                    ))}
                    {person.moreActivities > 0 && (
                      <div className={cx(s.row, s.sub1, s.slim)}>
                        <div className={cx(s.lb, s.subLb)}>
                          <span className={s.sub}>
                            {person.moreActivities} more{" "}
                            {person.moreActivities === 1 ? "activity" : "activities"}: no hours
                          </span>
                        </div>
                        <div className={s.dy} />
                      </div>
                    )}
                    {person.gets.map((g) => (
                      <div key={g.team} className={cx(s.row, s.sub1, s.gets)}>
                        <div className={cx(s.lb, s.subLb)}>
                          <TeamBadge name={g.team} />
                          {g.team} gets
                        </div>
                        <div className={s.dy}>
                          {g.boxes.map((b) => (
                            <Gets key={b.start} team={g.team} box={b} x={x} />
                          ))}
                        </div>
                      </div>
                    ))}
                    {person.parts?.map((part) => (
                      <div key={part.teamId} className={cx(s.row, s.sub1, s.gets)}>
                        <div className={cx(s.lb, s.partLb)} title={part.notIn}>
                          {part.notIn ?? `${part.team}: takes part in every sprint`}
                        </div>
                        <div className={s.dy}>
                          {part.taking.length > 0 && (
                            <LeaveMenu
                              person={person}
                              part={part}
                              onLeave={(fromSprintId) =>
                                onLeave?.({
                                  personId: person.id,
                                  teamId: part.teamId,
                                  fromSprintId,
                                })
                              }
                            />
                          )}
                        </div>
                      </div>
                    ))}
                    {renderDaysOff?.(person, { x, width: daysW })}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Leave on a team's row: a card with the team's sprints, "from <sprint> on" (FR-018). */
function LeaveMenu({
  person,
  part,
  onLeave,
  open,
}: {
  person: PersonRow;
  part: TeamPart;
  onLeave: (fromSprintId: string) => void;
  open?: boolean;
}) {
  return (
    <HoverPopover
      label={`Leave ${part.team}`}
      minWidth={0}
      openOnClick
      side="bottom"
      align="start"
      {...(open ? { open } : {})}
      content={
        <div className={s.leaveCard}>
          <div className={s.leaveTitle}>
            {person.name} stops taking part in {part.team}
          </div>
          {part.taking.map((sp) => (
            <button
              key={sp.sprintId}
              type="button"
              className={s.leaveItem}
              onClick={() => onLeave(sp.sprintId)}
            >
              From {sp.name} on
            </button>
          ))}
        </div>
      }
    >
      <button type="button" className={s.leave} aria-label={`Leave ${part.team}`}>
        Leave…
      </button>
    </HoverPopover>
  );
}

/** The period (block) that starts on the selection's first day: the editor then changes it instead of adding one. */
function periodStartingAt(person: PersonRow, selection: Selection): HourBlock | undefined {
  return person.blocks.find((b) => b.start === selection.start);
}

/** The hours of the period the selection starts in, by activity: the editor's first values. */
function valuesAt(person: PersonRow, selection: Selection): Record<string, string> {
  const values: Record<string, string> = {};
  for (const a of person.activities) {
    const at = a.blocks.find((b) => b.start <= selection.start && selection.start < b.end);
    if (at) values[a.key] = hText(at.hours);
  }
  return values;
}

function OffBandView({
  band,
  x,
  onOpen,
}: {
  band: PersonRow["off"][number];
  x: (d: Day) => number;
  onOpen: () => void;
}) {
  const style = { left: x(band.start), width: x(band.end) - x(band.start) };
  const label = <em className={cx(band.warning && s.warn)}>{band.label}</em>;
  return (
    <span
      data-keep
      className={s.off}
      style={style}
      role="button"
      tabIndex={0}
      title={band.title}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onOpen();
      }}
    >
      {label}
    </span>
  );
}

function Editor({
  person,
  editing,
  activities,
  left,
  onChange,
  onCancel,
  onSave,
  onRemove,
}: {
  person: PersonRow;
  editing: Editing;
  activities: SharedModel["activities"];
  left: number;
  onChange: (values: Record<string, string>) => void;
  onCancel: () => void;
  onSave: () => void;
  onRemove: () => void;
}) {
  const existing = periodStartingAt(person, editing.selection);
  const parsed = activities.map((a) => ({ a, p: parseEstimate(editing.values[a.key] ?? "") }));
  const invalid = parsed.some((x) => !x.p.ok);
  const any = parsed.some((x) => x.p.ok && x.p.value !== undefined);
  const title = useId();
  return (
    <div
      data-keep
      className={s.pop}
      role="dialog"
      aria-labelledby={title}
      style={{ left }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onCancel();
        }
      }}
    >
      <div id={title} className={s.popTitle}>
        {existing ? "Change period" : "Add period"} · {person.name} · {editing.selection.name}
      </div>
      <div className={s.sub}>{editing.selection.dates}</div>
      {editing.selection.notes.map((n) => (
        <div key={n} className={s.sub}>
          {n}
        </div>
      ))}
      <div className={s.fields}>
        {parsed.map(({ a, p }, i) => (
          <label key={a.key}>
            <span>{a.label}</span>
            <input
              className={s.input}
              inputMode="decimal"
              autoFocus={i === 0}
              placeholder={"–"}
              value={editing.values[a.key] ?? ""}
              aria-invalid={!p.ok || undefined}
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => onChange({ ...editing.values, [a.key]: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !invalid && any) {
                  e.preventDefault();
                  onSave();
                }
              }}
            />
          </label>
        ))}
      </div>
      <div className={s.sub}>Hours per day. Drag the edges to take more sprints.</div>
      <div className={s.actions}>
        {existing && (
          <span className={s.removeBtn}>
            <Button variant="ghost" onClick={onRemove}>
              Remove period
            </Button>
          </span>
        )}
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="secondary" disabled={invalid || !any} onClick={onSave}>
          Save
        </Button>
      </div>
    </div>
  );
}
