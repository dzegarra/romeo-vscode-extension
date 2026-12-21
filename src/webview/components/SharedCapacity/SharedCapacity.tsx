import {
  memo,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { dayToIso, type Day } from "../../../core/planner/dates.ts";
import { clampLabelWidth } from "../../../core/timeline/labelWidth.ts";
import type { JoinEdit, LeaveEdit } from "../../../core/planner/people/participation.ts";
import { workingDayList, type Hours } from "../../../core/planner/people/memberEdits.ts";
import { dayX, PINNED_MIN_W } from "../../../core/planner/geometry.ts";
import { AnimatePresence, motion, useReducedMotion } from "motion/react-sync";
import { CHILD_GROUP } from "../../motion.tsx";
import { PersonAvatar } from "../Avatar/PersonAvatar.tsx";
import { Button } from "../Button/Button.tsx";
import { DaysOffCalendar } from "../DaysOffCalendar/DaysOffCalendar.tsx";
import { DaysOffPopover } from "../DaysOffCalendar/DaysOffPopover.tsx";
import { LabelResizer } from "../../LabelResizer.tsx";
import { Glyph } from "../icons.tsx";
import { NowLine } from "../PlannerAxis/NowLine.tsx";
import { PlannerAxis, rangeText } from "../PlannerAxis/PlannerAxis.tsx";
import {} from "../Popover/Popover.tsx";
import {} from "../ui/popover/popover.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import {} from "../Hint/Hint.tsx";
import {} from "../TextField/TextField.tsx";
import { ViewState } from "../ViewState/ViewState.tsx";
import { unitsOf, type CapacityUnits } from "../../../core/planner/people/units.ts";
import { RenderCount } from "../../pageStore.ts";
import { capacityUi, useCapacityUi } from "../../planner/capacityUiStore.ts";
import { cx } from "../cx.ts";
import {} from "./activityColor.ts";
import {
  calendarMonths,
  orderedDays,
  repeatReadout,
  skipText,
  type ActivityInfo,
  type OffBand,
  type PersonRow,
  type SharedModel,
  type SprintBar,
} from "./model.ts";
import {
  isClick,
  NO_WHEEL,
  repeatHeld,
  stepsFromPx,
  wheelEvent,
  type RepeatKey,
  type WheelState,
} from "./barGesture.ts";
import s from "./SharedCapacity.module.css";
import { WriteMark } from "./WriteMark.tsx";
import { PersonDays } from "./PersonDays.tsx";
import { DayCard } from "./DayCard.tsx";
import { OffBandView, OffEditor } from "./DaysOffBand.tsx";
import { prefillOf, ExactCard } from "./ExactCard.tsx";
import {
  H_CAP,
  PX_PER_WEEK,
  DAY_W,
  CHAR_W,
  PAD_W,
  HANDLE_MIN,
  type BarAddress,
  type BarEdits,
  type RepeatAim,
  dayInLane,
  barKey,
  type WriteState,
  LOCKED_TEXT,
  writeKeyOf,
  type DaysOffRange,
  TimeUnit,
  hText,
  infoOf,
  round1,
} from "./shared.ts";

export interface SharedCapacityProps {
  /** Edits on the bars (T031); without it the bars are read-only. */
  bars?: BarEdits;
  /** The plan is locked (no Edit plan): bars take no edit, Set capacity… and Days off… are hidden, Copy is disabled (051/FR-013). */
  readOnly?: boolean;
  /** The write state of a bar (`person|teamId|sprintId`) or a person's days off (`person|daysOff`); none: written (051/FR-012). */
  writeStates?: Readonly<Record<string, WriteState>>;
  /** Retry on the "not saved" mark's card: writes the edits that were not saved again. */
  onRetryWrite?: () => void;
  /** `ready` draws `model`; the other states are the screen's own (reading, nobody to plan, error). */
  state?: "ready" | "reading" | "empty" | "error";
  model?: SharedModel;
  /** The error's text ("Team B · Iteration 14: 503. Nothing was changed."). */
  error?: string;
  onRetry?: () => void;
  /** The people shown open at first (stories). */
  initialOpen?: readonly string[];
  /** The people shown open, kept by the host (051); with `onOpenMembers`, the screen follows it. Ids of people no longer there are ignored. */
  openMembers?: readonly string[];
  onOpenMembers?: (ids: string[]) => void;
  /** The day card shown at first (stories): the person and the day. */
  initialHover?: { personId: string; day: Day };
  /** Remove user in the exact-hours card: the person stops taking part in the team in that sprint (045/FR-018). */
  onLeave?: (edit: LeaveEdit) => void;
  /** Capacity saved on a sprint the person does not take part in: they join the team in that sprint only (045/FR-018). */
  onJoin?: (edit: JoinEdit, hours?: Hours) => void;
  /** An end dragged or new dates typed: the range at `index` of the person's list. */
  onChangeDaysOff?: (personId: string, index: number, range: DaysOffRange) => void;
  /** Copy to the other teams: the range written to the person's teams that lack it (045/FR-011). */
  onCopyDaysOff?: (personId: string, range: DaysOffRange) => void;
  onRemoveDaysOff?: (personId: string, index: number) => void;
  /** The calendar's Save: the ISO days flipped (day off to working day, working day to day off). */
  onToggleDaysOff?: (personId: string, days: string[]) => void;
  /** The width of the people column, px (T025): the screen keeps it while open; `onLabelWidth` tells the end of a drag. */
  labelWidth?: number;
  onLabelWidth?: (width: number) => void;
  /** A days-off band selected at first (stories): its handles and editor. */
  initialBand?: { personId: string; index: number };
  /** A person's calendar popover, open at first (stories), with a range selected or a drag in progress. */
  initialCalendar?: { personId: string; toggled?: Day[] };
  /** A team sprint's exact-hours card, open at first (stories). */
  initialExact?: BarAddress;
  /** The repeat shown at first (stories): the key is held over this activity on this day. */
  initialAim?: { bar: BarAddress; activities: string[]; day: Day; sign?: 1 | -1 };
}

/** A segment's label by what fits (FR-003, board): "Dev 3" from 46 px, then "3" from 16 px, then none. */
export function segmentLabel(label: string, hours: number, width: number): string {
  const fits = (text: string, least: number): boolean =>
    width >= least && text.length * CHAR_W + PAD_W <= width;
  const short = `${label.slice(0, 3)} ${hText(hours)}`;
  if (label !== "" && fits(short, 46)) return short;
  return fits(hText(hours), 16) ? hText(hours) : "";
}

/** A person's team rows fold open and shut (only the height animates). Clipped while moving, never at rest: the exact-hours card hangs out of its row. */
function LaneFold({ reduce, children }: { reduce: boolean; children: ReactNode }) {
  const [moving, setMoving] = useState(false);
  return (
    <motion.div
      variants={CHILD_GROUP}
      initial="enter"
      animate="open"
      exit="exit"
      custom={reduce}
      onAnimationStart={() => setMoving(true)}
      onAnimationComplete={(def) => def === "open" && setMoving(false)}
      // clip, not hidden: a scroll container would break the sticky labels.
      style={moving ? { overflow: "clip" } : undefined}
    >
      {children}
    </motion.div>
  );
}

/** The bar as the hours of a gesture draw it (056/D3): its own pieces only; the board keeps the written hours. */
function withTyped(
  base: SprintBar,
  hours: Readonly<Record<string, number>>,
  activities: readonly ActivityInfo[],
  time: CapacityUnits["time"],
): SprintBar {
  const order = (key: string): number =>
    key === "" ? activities.length : activities.findIndex((a) => a.key === key);
  const segments = Object.entries(hours)
    .filter(([, v]) => v > 0)
    .map(([key, v]) => ({ key, hours: round1(v) }))
    .sort(
      (a, b) => (order(a.key) < 0 ? 1e9 : order(a.key)) - (order(b.key) < 0 ? 1e9 : order(b.key)),
    );
  const total = round1(Object.values(hours).reduce((a, b) => a + b, 0));
  return {
    ...base,
    segments,
    total,
    edited: true,
    empty: total === 0,
    title:
      total === 0
        ? `${base.name} · no ${time.long}`
        : `${base.name} · ${segments.map((g) => `${g.key === "" ? "Unassigned" : g.key} ${String(g.hours)}`).join(", ")} · ${hText(total)} ${time.short}/day`,
  };
}

/** A team sprint's bar in its lane: activities in proportion, a state, and an address for each piece (T031). */
const SprintBarView = memo(function SprintBarView({
  bar: written,
  personId,
  activities,
  x,
  edit,
  repeatKey,
  dayAt,
  mark,
  aim,
  onExact,
  locked,
  write,
  onRetry,
}: {
  bar: SprintBar;
  personId: string;
  activities: readonly ActivityInfo[];
  x: (d: Day) => number;
  edit: BarEdits | undefined;
  repeatKey: RepeatKey;
  /** The day under a pixel of the lane. */
  dayAt: (lane: Element, clientX: number) => Day;
  /** This sprint takes a repeated step, or is skipped (and why). */
  mark: { kind: "target" } | { kind: "skipped"; reason: string } | undefined;
  /** The pointer is over this bar: what a repeat would reach is shown from here. */
  aim: (aim: RepeatAim | undefined) => void;
  onExact: (bar: BarAddress) => void;
  /** The plan is locked: the bar keeps its colour and takes no edit (051/FR-013). */
  locked: boolean;
  /** The bar's write is running, not saved or in conflict (051/FR-012). */
  write: WriteState | undefined;
  onRetry: (() => void) | undefined;
}) {
  const time = useContext(TimeUnit);
  // The hours of a step, wheel or drag are held here (056/D3): each step redraws this bar only.
  const typed = useCapacityUi(
    (st) => st.pending[personId]?.[`${written.teamId}/${written.sprintId}`],
  );
  const bar = useMemo(
    () => (typed ? withTyped(written, typed, activities, time) : written),
    [written, typed, activities, time],
  );
  const width = x(bar.end) - x(bar.start) - 4;
  const address = { "data-person": personId, "data-team": bar.teamId, "data-sprint": bar.sprintId };
  const id = { personId, teamId: bar.teamId, sprintId: bar.sprintId };
  const writable = edit !== undefined && !bar.past && !bar.empty && !locked;
  const [picked, setPicked] = useState<string | undefined>();
  const current = bar.segments.find((g) => g.key === picked) ?? bar.segments[0];
  const pxPerHour = bar.total > 0 ? (width - bar.segments.length + 1) / bar.total : 0;
  const drag = useRef<{ x: number; applied: number; day: Day } | undefined>(undefined);
  /** The last day the pointer was over on this bar: where the keys repeat. */
  const lastDay = useRef<Day>(bar.start);
  /** Where the press on the bar started: a click that moved 3 px or more is a drag and opens nothing (051/FR-018). */
  const down = useRef<{ x: number; y: number } | undefined>(undefined);
  const onBarKey = (e: KeyboardEvent<HTMLElement>): void => {
    const own = (k: RepeatKey): boolean => repeatKey === k;
    if (
      !writable ||
      !current ||
      (e.altKey && !own("alt")) ||
      (e.ctrlKey && !own("ctrl")) ||
      e.metaKey
    )
      return;
    const at = bar.segments.indexOf(current);
    if (e.key === "Enter") {
      if (e.target !== e.currentTarget) return;
      onExact(id);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      const next = bar.segments[at + (e.key === "ArrowLeft" ? -1 : 1)];
      if (next) setPicked(next.key);
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const held = repeatHeld(repeatKey, { ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey });
      edit.step(id, current.key, e.key === "ArrowUp" ? 1 : -1, held ? lastDay.current : undefined);
    } else if (e.key === "Delete") {
      edit.remove(id, current.key);
    } else return;
    e.preventDefault();
  };
  return (
    <RenderCount id="Cap.Bar">
      <span
        className={cx(s.sb, bar.edited && s.edt, bar.past && s.pastBar, bar.empty && s.noHours)}
        style={{ left: x(bar.start) + 2, width }}
        title={mark?.kind === "skipped" ? `Skipped: ${skipText(mark.reason)}` : bar.title}
        data-bar=""
        data-writable={writable ? "" : undefined}
        data-write={write?.state}
        data-repeat={mark?.kind}
        tabIndex={writable ? 0 : undefined}
        onKeyDown={onBarKey}
        onPointerDown={(e) => {
          down.current = e.button === 0 ? { x: e.clientX, y: e.clientY } : undefined;
        }}
        onClick={(e) => {
          const pressed = down.current;
          down.current = undefined;
          if (!writable || e.defaultPrevented) return;
          // A handle, the write mark and its card have their own press.
          if ((e.target as Element).closest("[data-boundary],[data-mark]")) return;
          if (isClick(pressed, { x: e.clientX, y: e.clientY })) onExact(id);
        }}
        onPointerMove={(e) => {
          const lane = e.currentTarget.parentElement;
          if (lane) lastDay.current = dayAt(lane, e.clientX);
        }}
        onPointerLeave={() => edit?.flush?.(id)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) edit?.flush?.(id);
        }}
        {...address}
      >
        {bar.past && (
          <b className={s.lk} aria-label="Past: read-only" role="img">
            <Glyph name="lock" />
          </b>
        )}
        {bar.empty
          ? edit?.set &&
            !bar.past &&
            // Locked: no Add (051/FR-013), the empty slot stays.
            (locked ? null : (
              <span
                className={s.add}
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  onExact(id);
                }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" && e.key !== " ") return;
                  e.preventDefault();
                  e.stopPropagation();
                  onExact(id);
                }}
              >
                Set capacity…
              </span>
            ))
          : bar.segments.map((g, i) => {
              const info = infoOf(activities, g.key);
              const segW = ((width - bar.segments.length + 1) * g.hours) / bar.total;
              const next = bar.segments[i + 1];
              const nextW = next ? ((width - bar.segments.length + 1) * next.hours) / bar.total : 0;
              return (
                <span
                  key={g.key}
                  className={s.cell}
                  style={{ flex: `${String((g.hours / bar.total) * 100)} 1 0` }}
                >
                  <i
                    className={s.part}
                    style={{ ["--c" as string]: info.colour }}
                    title={
                      writable
                        ? `${info.label} ${hText(g.hours)} ${time.short}/day · scroll to change`
                        : locked && !bar.past && !bar.empty
                          ? `${info.label} ${hText(g.hours)} ${time.short}/day · ${LOCKED_TEXT}`
                          : `${info.label} ${hText(g.hours)}`
                    }
                    data-activity={g.key}
                    data-picked={writable && current?.key === g.key ? "" : undefined}
                    {...address}
                  >
                    {segmentLabel(info.label, g.hours, segW)}
                  </i>
                  {next && writable && segW >= HANDLE_MIN && nextW >= HANDLE_MIN && (
                    <b
                      className={s.cutAt}
                      data-boundary=""
                      data-before={g.key}
                      data-after={next.key}
                      {...address}
                      {...{
                        role: "separator",
                        "aria-orientation": "vertical" as const,
                        "aria-label": `Move ${time.long} between ${info.label} and ${infoOf(activities, next.key).label}`,
                        "aria-valuenow": g.hours,
                        tabIndex: 0,
                        onPointerDown: (e: PointerEvent<HTMLElement>) => {
                          if (e.button !== 0) return;
                          e.stopPropagation();
                          e.currentTarget.setPointerCapture(e.pointerId);
                          const lane = e.currentTarget.closest("[data-bar]")?.parentElement;
                          // The repeat's day is where the drag starts.
                          const day = lane ? dayAt(lane, e.clientX) : bar.start;
                          drag.current = { x: e.clientX, applied: 0, day };
                          aim({ bar: id, activities: [g.key, next.key], day, frozen: true });
                        },
                        onPointerMove: (e: PointerEvent<HTMLElement>) => {
                          const d = drag.current;
                          if (!d) return;
                          const delta =
                            stepsFromPx(e.clientX - d.x, pxPerHour, time.step) - d.applied;
                          const held = repeatHeld(repeatKey, {
                            ctrl: e.ctrlKey || e.metaKey,
                            alt: e.altKey,
                            shift: e.shiftKey,
                          });
                          if (delta !== 0)
                            d.applied += edit.drag(
                              id,
                              g.key,
                              next.key,
                              delta,
                              held ? d.day : undefined,
                            );
                        },
                        onPointerUp: () => {
                          drag.current = undefined;
                          aim(undefined);
                        },
                        onPointerCancel: () => {
                          drag.current = undefined;
                          aim(undefined);
                        },
                        onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
                          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                          e.preventDefault();
                          e.stopPropagation();
                          const held = repeatHeld(repeatKey, {
                            ctrl: e.ctrlKey,
                            alt: e.altKey,
                            shift: e.shiftKey,
                          });
                          edit.drag(
                            id,
                            g.key,
                            next.key,
                            e.key === "ArrowRight" ? 1 : -1,
                            held ? lastDay.current : undefined,
                          );
                        },
                      }}
                    />
                  )}
                </span>
              );
            })}
        {write && <WriteMark write={write} onRetry={onRetry} locked={locked} />}
      </span>
    </RenderCount>
  );
});

/** A band of days off drawn on a person's header, and an end dragged (kept from T023). */
interface BandSel {
  personId: string;
  index: number;
}

interface BandDrag {
  personId: string;
  index: number;
  fixed: Day;
  day: Day;
  /** The band's own first and last day: a release with no change writes nothing. */
  was: readonly [Day, Day];
}

/** What a person's section calls: one object for the whole board, made once, so the sections keep their props (056/D2). */
interface SectionHandlers {
  toggle: (id: string) => void;
  setCalendar: (id: string | undefined) => void;
  move: (e: PointerEvent<HTMLElement>, person: PersonRow) => void;
  leaveStrip: () => void;
  release: (person: PersonRow) => void;
  cancelDrag: () => void;
  keys: (e: KeyboardEvent<HTMLElement>, person: PersonRow) => void;
  clearHover: () => void;
  selectBand: (personId: string, index: number | undefined) => void;
  clearBand: () => void;
  pressEdge: (
    e: PointerEvent<HTMLElement>,
    personId: string,
    band: OffBand,
    start: boolean,
  ) => void;
  setExact: (bar: BarAddress | undefined) => void;
  setAim: (aim: RepeatAim | undefined) => void;
  toggleDaysOff: (personId: string, days: string[]) => void;
  changeDaysOff: (personId: string, index: number, range: DaysOffRange) => void;
  copyDaysOff: (personId: string, range: DaysOffRange) => void;
  removeDaysOff: (personId: string, index: number) => void;
  leaveTeam: (edit: LeaveEdit) => void;
  join: (edit: JoinEdit, hours?: Hours) => void;
  retry: () => void;
  daysText: (a: Day, b: Day) => string;
}

/** What a repeat shows on one person's bars: the marks of its sprints, and the readout on the lane of the aim. */
interface PersonView {
  marks: ReadonlyMap<string, { kind: "target" } | { kind: "skipped"; reason: string }>;
  readout: { teamId: string; day: Day; text: string } | undefined;
}

interface SectionProps {
  person: PersonRow;
  model: SharedModel;
  x: (d: Day) => number;
  dayAt: (el: Element, clientX: number) => Day;
  fit: (left: number, cardW: number) => number;
  h: SectionHandlers;
  readOnly: boolean;
  reduceMotion: boolean;
  bars: BarEdits | undefined;
  repeatKey: RepeatKey;
  writeStates: SharedCapacityProps["writeStates"];
  hasRetry: boolean;
  canLeave: boolean;
  canJoin: boolean;
  /** The day of this person's card, when the pointer is on it. */
  hoverDay: Day | undefined;
  calendarOpen: boolean;
  initialToggled: Day[] | undefined;
  /** The index of this person's selected days-off band. */
  band: number | undefined;
  /** The drag on an end of this person's band. */
  bandDrag: BandDrag | undefined;
  /** Some band's end is being dragged (any person). */
  anyDrag: boolean;
  exact: BarAddress | undefined;
  view: PersonView | undefined;
}

/** The write states of one person's bars and days off: they start with the person's id. */
function sameWrites(
  a: SharedCapacityProps["writeStates"],
  b: SharedCapacityProps["writeStates"],
  personId: string,
): boolean {
  if (a === b) return true;
  const prefix = `${personId}|`;
  const own = (w: SharedCapacityProps["writeStates"]): [string, WriteState][] =>
    Object.entries(w ?? {}).filter(([k]) => k.startsWith(prefix));
  const left = own(a);
  const right = own(b);
  return left.length === right.length && left.every(([k, v]) => b?.[k] === v);
}

const shallowEqual = (a: object, b: object): boolean => {
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((k) => Object.is(x[k], y[k]));
};

/** A person's section: the header with its day bars, and the lane of each team when it is open. */
const PersonSection = memo(
  function PersonSection({
    person,
    model,
    x,
    dayAt,
    fit,
    h,
    readOnly,
    reduceMotion,
    bars,
    repeatKey,
    writeStates,
    hasRetry,
    canLeave,
    canJoin,
    hoverDay,
    calendarOpen,
    initialToggled,
    band,
    bandDrag,
    anyDrag,
    exact,
    view,
  }: SectionProps) {
    const time = useContext(TimeUnit);
    const u = time.short;
    const target = model.dailyTarget;
    // Each section reads its own fold: opening a person draws that person only (051/FR-019, 056/D2).
    const isOpen = useCapacityUi((st) => person.id in st.openPeople);
    const strip = useRef<HTMLDivElement>(null);
    const hovered =
      hoverDay === undefined ? undefined : person.days.find((b) => b.day === hoverDay);
    const retry = hasRetry ? h.retry : undefined;
    const bandOf = (index: number): OffBand | undefined =>
      person.off.find((o) => o.index === index);
    const editing = band === undefined || anyDrag ? undefined : bandOf(band);
    return (
      <RenderCount id="Cap.Section">
        <div className={cx(s.person, isOpen && s.opened)}>
          <div className={s.row}>
            <RenderCount id="Cap.Person">
              <div className={s.lb}>
                <button /* style-ok: whole-card button */
                  type="button"
                  className={s.who}
                  aria-expanded={isOpen}
                  aria-label={`${person.name}: ${isOpen ? "hide" : "show"} teams`}
                  onClick={() => h.toggle(person.id)}
                >
                  <PersonAvatar person={person.id} name={person.name} size="md" />
                  <span className={s.name}>
                    <span className={s.nameText}>{person.name}</span>
                    <span className={s.meta}>
                      {person.teams.map((t) => (
                        <TeamBadge key={t} name={t} size="sm" />
                      ))}
                      {person.over > 0 && (
                        <small
                          className={s.so}
                          title={`${String(person.over)} days over ${hText(target)} ${u}`}
                        >{`▲ ${String(person.over)}`}</small>
                      )}
                      {person.under > 0 && (
                        <small
                          className={s.su}
                          title={`${String(person.under)} days under ${hText(target)} ${u}`}
                        >{`▽ ${String(person.under)}`}</small>
                      )}
                    </span>
                  </span>
                </button>
                <span className={s.teams}>
                  {/* Locked: no Days off… (051/FR-013) */}
                  {readOnly ? null : (
                    <DaysOffPopover
                      open={calendarOpen}
                      onClose={() => h.setCalendar(undefined)}
                      content={
                        <DaysOffCalendar
                          person={person.name}
                          span={`${rangeText(Math.max(model.from, model.today), model.to)}, all teams`}
                          months={calendarMonths({
                            from: model.from,
                            to: model.to,
                            today: model.today,
                            bands: person.off,
                          })}
                          {...(initialToggled ? { initialToggled } : {})}
                          onSave={(days) => {
                            h.toggleDaysOff(person.id, days);
                            h.setCalendar(undefined);
                          }}
                          onCancel={() => h.setCalendar(undefined)}
                        />
                      }
                    >
                      <Button
                        variant="icon"
                        compact
                        label="Days off…"
                        expanded={calendarOpen}
                        onClick={() => h.setCalendar(calendarOpen ? undefined : person.id)}
                      >
                        <span className={s.beach} aria-hidden="true">
                          🏖️
                        </span>
                      </Button>
                    </DaysOffPopover>
                  )}
                  <Button
                    variant="icon"
                    compact
                    icon={isOpen ? "chevron-down" : "chevron-right"}
                    label={isOpen ? "Hide teams" : "Show teams"}
                    folds={isOpen ? "open" : "closed"}
                    onClick={() => h.toggle(person.id)}
                  />
                </span>
              </div>
            </RenderCount>
            <div
              ref={strip}
              className={s.dy}
              role="group"
              tabIndex={0}
              data-dy
              aria-label={`${person.name}: ${time.long} per day, against ${hText(target)} ${u}`}
              onPointerMove={(e) => h.move(e, person)}
              onPointerLeave={h.leaveStrip}
              onPointerUp={() => h.release(person)}
              onPointerCancel={h.cancelDrag}
              onKeyDown={(e) => h.keys(e, person)}
              onBlur={h.clearHover}
            >
              <i className={s.target} aria-hidden>
                <em>{`${hText(target)} ${u}`}</em>
              </i>
              <PersonDays
                person={person}
                target={target}
                activities={model.activities}
                x={x}
                hoverDay={hovered?.day}
              />
              {person.off.map((o) => (
                <OffBandView
                  key={`${String(o.start)}${o.status ?? ""}`}
                  band={o}
                  personId={person.id}
                  locked={readOnly}
                  {...(writeStates?.[`${person.id}|daysOff`] &&
                  o === (person.off.find((b) => b.warning || b.status) ?? person.off[0])
                    ? { write: writeStates[`${person.id}|daysOff`] as WriteState }
                    : {})}
                  onRetry={retry}
                  x={x}
                  selected={band !== undefined && band === o.index}
                  dragging={anyDrag}
                  onSelect={h.selectBand}
                  onEdge={h.pressEdge}
                />
              ))}
              {bandDrag && (
                <span
                  className={s.selb}
                  style={{
                    left: x(orderedDays(bandDrag.fixed, bandDrag.day).first),
                    width:
                      x(orderedDays(bandDrag.fixed, bandDrag.day).last + 1) -
                      x(orderedDays(bandDrag.fixed, bandDrag.day).first),
                  }}
                >
                  <span className={s.dragLabel}>
                    {(() => {
                      const { first, last } = orderedDays(bandDrag.fixed, bandDrag.day);
                      return h.daysText(first, last);
                    })()}
                  </span>
                </span>
              )}
              <AnimatePresence>
                {editing && band !== undefined && (
                  <OffEditor
                    key={`${String(band)}${editing.from ?? ""}`}
                    person={person}
                    band={editing}
                    left={x(editing.start)}
                    span={x(editing.end) - x(editing.start)}
                    locked={readOnly}
                    onCopy={(range) => {
                      h.copyDaysOff(person.id, range);
                      h.clearBand();
                    }}
                    onCancel={h.clearBand}
                    onSave={(range) => {
                      h.changeDaysOff(person.id, band, range);
                      h.clearBand();
                    }}
                    onRemove={() => {
                      h.removeDaysOff(person.id, band);
                      h.clearBand();
                    }}
                  />
                )}
              </AnimatePresence>
            </div>
            <DayCard
              bar={hovered}
              target={target}
              activities={model.activities}
              strip={strip}
              left={hovered ? x(hovered.day) : 0}
              width={hovered ? x(hovered.day + 1) - x(hovered.day) : 0}
              onClose={h.clearHover}
            />
          </div>
          <AnimatePresence initial={false}>
            {isOpen && (
              <LaneFold key="lanes" reduce={reduceMotion}>
                {person.lanes.map((lane) => {
                  const exactBar =
                    exact?.teamId === lane.teamId
                      ? lane.bars.find((b) => b.sprintId === exact.sprintId)
                      : undefined;
                  return (
                    <RenderCount key={lane.teamId} id="Cap.Lane">
                      <div className={cx(s.row, s.lane)}>
                        <div className={cx(s.lb, s.subLb)} title={lane.part?.teamOff}>
                          <TeamBadge name={lane.team} />
                          {lane.part?.teamOff && (
                            <span className={s.teamOff}>{lane.part.teamOff}</span>
                          )}
                        </div>
                        <div className={cx(s.dy, s.grid)}>
                          {lane.bars.map((b) => (
                            <SprintBarView
                              key={b.sprintId}
                              bar={b}
                              personId={person.id}
                              activities={model.activities}
                              x={x}
                              edit={bars}
                              repeatKey={repeatKey}
                              dayAt={dayAt}
                              mark={view?.marks.get(
                                barKey({
                                  personId: person.id,
                                  teamId: b.teamId,
                                  sprintId: b.sprintId,
                                }),
                              )}
                              aim={h.setAim}
                              onExact={h.setExact}
                              locked={readOnly}
                              write={
                                writeStates?.[
                                  writeKeyOf({
                                    personId: person.id,
                                    teamId: b.teamId,
                                    sprintId: b.sprintId,
                                  })
                                ]
                              }
                              onRetry={retry}
                            />
                          ))}
                          {view?.readout && view.readout.teamId === lane.teamId && (
                            <span
                              className={s.readout}
                              role="status"
                              style={{
                                left: fit(
                                  x(view.readout.day) + 8,
                                  view.readout.text.length * 7 + 24,
                                ),
                              }}
                            >
                              {view.readout.text}
                            </span>
                          )}
                          <AnimatePresence>
                            {exact && exactBar && (
                              <ExactCard
                                key={barKey(exact)}
                                person={person}
                                team={lane.team}
                                bar={exactBar}
                                prefill={prefillOf(lane.bars, exactBar)}
                                activities={model.activities}
                                workingDays={model.workingDays}
                                target={target}
                                left={x(exactBar.start)}
                                span={x(exactBar.end) - x(exactBar.start)}
                                onCancel={() => h.setExact(undefined)}
                                {...(canLeave && !exactBar.joins
                                  ? {
                                      onRemove: () => {
                                        h.leaveTeam({
                                          personId: person.id,
                                          teamId: lane.part?.teamId ?? lane.teamId,
                                          fromSprintId: exact.sprintId,
                                          onlyThis: true,
                                        });
                                        h.setExact(undefined);
                                      },
                                    }
                                  : {})}
                                onSave={(hours) => {
                                  // A join and its hours are one write (two would race).
                                  if (canJoin && exactBar.joins)
                                    h.join(
                                      {
                                        personId: person.id,
                                        teamId: lane.part?.teamId ?? lane.teamId,
                                        fromSprintId: exact.sprintId,
                                        onlyThis: true,
                                      },
                                      hours,
                                    );
                                  else bars?.set?.(exact, hours);
                                  h.setExact(undefined);
                                }}
                              />
                            )}
                          </AnimatePresence>
                        </div>
                      </div>
                    </RenderCount>
                  );
                })}
              </LaneFold>
            )}
          </AnimatePresence>
        </div>
      </RenderCount>
    );
  },
  (a, b) => {
    for (const k of Object.keys(a) as (keyof SectionProps)[]) {
      if (k === "writeStates") continue;
      // A section never reads the other people: the model counts as equal when all but `people` is (056/D5).
      if (k === "model") {
        const { people: _a, ...rest } = a.model;
        const { people: _b, ...other } = b.model;
        if (!shallowEqual(rest, other)) return false;
        continue;
      }
      if (!Object.is(a[k], b[k])) return false;
    }
    return sameWrites(a.writeStates, b.writeStates, a.person.id);
  },
);

/** The part of a repeat's view that is on one person's bars: nothing (the same value) for the others. */
function personViewOf(
  view:
    | {
        aim: RepeatAim;
        marks: ReadonlyMap<string, { kind: "target" } | { kind: "skipped"; reason: string }>;
        text: string;
      }
    | undefined,
  personId: string,
): PersonView | undefined {
  if (!view) return undefined;
  const prefix = `${personId}/`;
  const marks = new Map([...view.marks].filter(([k]) => k.startsWith(prefix)));
  const readout =
    view.aim.bar.personId === personId
      ? { teamId: view.aim.bar.teamId, day: view.aim.day, text: view.text }
      : undefined;
  return marks.size === 0 && !readout ? undefined : { marks, readout };
}

/**
 * The Members capacity view (045/FR-001–FR-005, FR-015, FR-016, FR-020): one sprint ruler per team cadence; per person
 * a header of day bars stacked by activity against the daily target; opened, one lane per team with a bar per team
 * sprint split by activity. Hovering a day opens its card. Holes and days off are drawn on the header. Draws what
 * `buildSharedModel` made; the editing on the bars is `useSharedCapacity`'s (T031).
 */
function SharedCapacityBoard({
  bars,
  readOnly = false,
  writeStates,
  onRetryWrite,
  state = "ready",
  model,
  error,
  onRetry,
  initialOpen = [],
  openMembers,
  onOpenMembers,
  initialHover,
  onLeave,
  onJoin,
  onChangeDaysOff,
  onCopyDaysOff,
  onRemoveDaysOff,
  onToggleDaysOff,
  labelWidth,
  onLabelWidth,
  initialBand,
  initialCalendar,
  initialExact,
  initialAim,
}: SharedCapacityProps) {
  const time = model?.units?.time ?? unitsOf(undefined).time;
  // The people shown open live in the page's UI store; each section reads its own (056/D2). Controlled by the host
  // (`openMembers`), the store follows it; on its own, it starts with `initialOpen`.
  const controlled = onOpenMembers !== undefined;
  useState(() => {
    if (!controlled) capacityUi.getState().setPeople(initialOpen);
  });
  useLayoutEffect(() => {
    if (openMembers !== undefined) capacityUi.getState().setPeople(openMembers);
  }, [openMembers]);
  const reduceMotion = useReducedMotion() ?? false;
  const [hover, setHover] = useState<{ personId: string; day: Day } | undefined>(initialHover);
  const [band, setBand] = useState<BandSel | undefined>(initialBand);
  const [bandDrag, setBandDrag] = useState<BandDrag | undefined>();
  const [calendar, setCalendar] = useState<string | undefined>(initialCalendar?.personId);
  // The exact-hours card (FR-008) and the repeat (FR-009): what the pointer is over and whether the key is down.
  const [exact, setExact] = useState<BarAddress | undefined>(initialExact);
  const [aim, setAim] = useState<RepeatAim | undefined>(initialAim);
  const [held, setHeld] = useState(initialAim !== undefined);
  const repeatKey: RepeatKey = model?.repeatModifier ?? "ctrl";
  const live = useRef({ key: repeatKey, from: model?.from ?? 0 });
  live.current = { key: repeatKey, from: model?.from ?? 0 };
  // The people column: its width while the pointer drags, the panel it is clamped to.
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const [panelWidth, setPanelWidth] = useState(() => window.innerWidth);
  const [labelW, setLabelW] = useState(labelWidth ?? PINNED_MIN_W);
  useEffect(() => setLabelW(labelWidth ?? PINNED_MIN_W), [labelWidth]);
  useEffect(() => {
    const el = rootEl;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setPanelWidth(el.clientWidth || window.innerWidth));
    ro.observe(el);
    setPanelWidth(el.clientWidth || window.innerWidth);
    return () => ro.disconnect();
  }, [rootEl]);

  // The scroll container the board sits in: cards are fitted to its view again when it scrolls (or resizes).
  const [scroller, setScroller] = useState<HTMLElement | null>(null);
  const [, setView] = useState(0);
  const cardsOpen = useRef(false);
  useEffect(() => {
    let el = rootEl?.parentElement ?? null;
    while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowX)) el = el.parentElement;
    setScroller(el);
    if (!el) return;
    const again = (): void => {
      if (cardsOpen.current) setView((n) => n + 1);
    };
    el.addEventListener("scroll", again, { passive: true });
    return () => el.removeEventListener("scroll", again);
  }, [rootEl]);

  // The wheel (FR-007): one native listener for all bars; the gesture's owner is kept between events.
  const wheel = useRef<{ state: WheelState; target: [BarAddress, string] | undefined }>({
    state: NO_WHEEL,
    target: undefined,
  });
  const editBars = useRef(bars);
  editBars.current = bars;
  useEffect(() => {
    const el = rootEl;
    if (!el) return;
    const onWheel = (e: WheelEvent): void => {
      const hit = e.target instanceof Element ? e.target : undefined;
      const overBar = hit?.closest<HTMLElement>("[data-bar]");
      const part = hit?.closest<HTMLElement>("[data-activity][data-person]");
      const ctrl = e.ctrlKey || e.metaKey;
      const key = live.current.key;
      // Over a bar, Ctrl + wheel (a pinch too) never zooms the page, and Shift + wheel never pans when Shift repeats.
      if (overBar && (ctrl || (e.shiftKey && key === "shift"))) e.preventDefault();
      const writable = part?.closest("[data-writable]") != null;
      const out = wheelEvent(wheel.current.state, {
        at: e.timeStamp,
        deltaX: e.deltaX,
        deltaY: e.deltaY,
        deltaMode: e.deltaMode,
        shift: e.shiftKey,
        ctrl,
        alt: e.altKey,
        repeatKey: key,
        onActivity: writable && editBars.current !== undefined,
      });
      wheel.current.state = out.state;
      // The gesture stays on the activity it started on.
      if (out.fresh)
        wheel.current.target =
          out.action === "edit" && part
            ? [
                {
                  personId: part.dataset["person"] ?? "",
                  teamId: part.dataset["team"] ?? "",
                  sprintId: part.dataset["sprint"] ?? "",
                },
                part.dataset["activity"] ?? "",
              ]
            : undefined;
      const target = wheel.current.target;
      if (out.action !== "edit" || !target) return;
      e.preventDefault();
      e.stopPropagation();
      if (out.notches === 0) return;
      const lane = (part ?? overBar)?.closest("[data-bar]")?.parentElement;
      const day = lane ? dayInLane(lane, e.clientX, live.current.from) : undefined;
      editBars.current?.step(target[0], target[1], out.notches, out.repeat ? day : undefined);
      if (out.repeat) setAim((cur) => (cur ? { ...cur, sign: out.notches > 0 ? 1 : -1 } : cur));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [rootEl]);

  // The repeat's aim (FR-009): the activity or boundary under the pointer, and whether the modifier is down.
  useEffect(() => {
    const el = rootEl;
    if (!el) return;
    const flags = (e: globalThis.KeyboardEvent | globalThis.PointerEvent | WheelEvent): void =>
      setHeld(
        repeatHeld(live.current.key, {
          ctrl: e.ctrlKey || e.metaKey,
          alt: e.altKey,
          shift: e.shiftKey,
        }),
      );
    const onMove = (e: globalThis.PointerEvent): void => {
      flags(e);
      const hit = e.target instanceof Element ? e.target : undefined;
      const spot = hit?.closest<HTMLElement>(
        "[data-activity][data-person],[data-boundary][data-person]",
      );
      const bar = spot?.closest<HTMLElement>("[data-writable]");
      const lane = bar?.parentElement;
      if (!spot || !bar || !lane) return setAim((cur) => (cur?.frozen ? cur : undefined));
      const activities =
        spot.dataset["activity"] !== undefined
          ? [spot.dataset["activity"]]
          : [spot.dataset["before"] ?? "", spot.dataset["after"] ?? ""];
      const next: RepeatAim = {
        bar: {
          personId: spot.dataset["person"] ?? "",
          teamId: spot.dataset["team"] ?? "",
          sprintId: spot.dataset["sprint"] ?? "",
        },
        activities,
        day: dayInLane(lane, e.clientX, live.current.from),
      };
      setAim((cur) => {
        if (cur?.frozen) return cur;
        const same =
          cur &&
          barKey(cur.bar) === barKey(next.bar) &&
          cur.day === next.day &&
          cur.activities.join("|") === activities.join("|");
        return same ? cur : next;
      });
    };
    const onLeave = (): void => setAim((cur) => (cur?.frozen ? cur : undefined));
    const onKey = (e: globalThis.KeyboardEvent): void => flags(e);
    const onBlur = (): void => setHeld(false);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", onBlur);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", onBlur);
    };
  }, [rootEl]);

  // Only the first day matters: a person's change leaves `x`, and so every section's props, as they were (056/D5).
  const modelFrom = model?.from;
  const x = useCallback(
    (day: Day): number => (modelFrom !== undefined ? dayX(day, modelFrom, PX_PER_WEEK) : 0),
    [modelFrom],
  );
  const labelPx = clampLabelWidth(labelW, panelWidth, PINNED_MIN_W);
  const daysW = model ? x(model.to + 1) : 0;
  // The latest of what the handlers read: they are made once, so the sections keep the props they were given.
  const ui = useRef({ model, hover, band, bandDrag, scroller, openMembers });
  ui.current = { model, hover, band, bandDrag, scroller, openMembers };
  const calls = useRef({
    onChangeDaysOff,
    onCopyDaysOff,
    onRemoveDaysOff,
    onToggleDaysOff,
    onLeave,
    onJoin,
    onRetryWrite,
    onOpenMembers,
  });
  calls.current = {
    onChangeDaysOff,
    onCopyDaysOff,
    onRemoveDaysOff,
    onToggleDaysOff,
    onLeave,
    onJoin,
    onRetryWrite,
    onOpenMembers,
  };
  /** The day under `clientX` in a person's strip. */
  const dayAt = useCallback(
    (el: Element, clientX: number): Day =>
      Math.floor(
        (ui.current.model?.from ?? 0) +
          ((clientX - el.getBoundingClientRect().left) * 7) / PX_PER_WEEK,
      ),
    [],
  );
  /** A card's left, kept inside the part of the days area that is on screen (the scroll container's view). */
  const fit = useCallback(
    (left: number, cardW: number): number => {
      const el = scroller;
      const first = el ? el.scrollLeft : 0;
      const right = el ? first + el.clientWidth - labelPx : daysW;
      return Math.max(first, 0, Math.min(left, Math.min(daysW, right) - cardW - 8));
    },
    [scroller, labelPx, daysW],
  );
  const handlers = useMemo<SectionHandlers>(() => {
    /** The days-off editor sits inside the strip: its pointer and key events are not the strip's. */
    const fromEditor = (e: { target: EventTarget }): boolean =>
      e.target instanceof Element && e.target.closest('[role="dialog"]') !== null;
    return {
      toggle: (id) => {
        capacityUi.getState().togglePerson(id);
        calls.current.onOpenMembers?.(Object.keys(capacityUi.getState().openPeople));
      },
      setCalendar,
      move: (e, person) => {
        const { hover: cur, bandDrag: drag } = ui.current;
        if (!drag && fromEditor(e)) {
          if (cur) setHover(undefined);
          return;
        }
        const day = dayAt(e.currentTarget, e.clientX);
        if (drag && drag.day !== day) setBandDrag({ ...drag, day });
        if (drag) return;
        const over = person.days.some((b) => b.day === day);
        if (over && (cur?.personId !== person.id || cur.day !== day))
          setHover({ personId: person.id, day });
        if (!over && cur) setHover(undefined);
      },
      leaveStrip: () => {
        if (!ui.current.bandDrag) setHover(undefined);
      },
      release: (person) => {
        const drag = ui.current.bandDrag;
        if (!drag) return;
        const { first, last } = orderedDays(drag.fixed, drag.day);
        setBandDrag(undefined);
        if (first !== drag.was[0] || last !== drag.was[1])
          calls.current.onChangeDaysOff?.(person.id, drag.index, {
            start: dayToIso(first),
            end: dayToIso(last),
          });
        setBand(undefined);
      },
      cancelDrag: () => setBandDrag(undefined),
      /** ← and → on the focused header move the card from day to day. */
      keys: (e, person) => {
        if (fromEditor(e)) return;
        if (e.key === "Escape") return setHover(undefined);
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        const cur = ui.current.hover;
        const at =
          cur?.personId === person.id ? person.days.findIndex((b) => b.day === cur.day) : -1;
        const next =
          e.key === "ArrowRight"
            ? person.days[at + 1]
            : person.days[at < 0 ? person.days.length - 1 : at - 1];
        if (next) setHover({ personId: person.id, day: next.day });
      },
      clearHover: () => setHover(undefined),
      selectBand: (personId, index) => {
        if (index === undefined) return;
        const cur = ui.current.band;
        setBand(
          cur?.personId === personId && cur.index === index ? undefined : { personId, index },
        );
      },
      clearBand: () => setBand(undefined),
      /** The press on an end handle of a days-off band. */
      pressEdge: (e, personId, b, start) => {
        const dy = e.currentTarget.closest<HTMLElement>("[data-dy]");
        if (e.button !== 0 || !dy || b.index === undefined) return;
        e.stopPropagation();
        dy.setPointerCapture(e.pointerId);
        setBandDrag({
          personId,
          index: b.index,
          fixed: start ? b.end - 1 : b.start,
          day: start ? b.start : b.end - 1,
          was: [b.start, b.end - 1],
        });
      },
      setExact,
      setAim,
      toggleDaysOff: (id, days) => calls.current.onToggleDaysOff?.(id, days),
      changeDaysOff: (id, index, range) => calls.current.onChangeDaysOff?.(id, index, range),
      copyDaysOff: (id, range) => calls.current.onCopyDaysOff?.(id, range),
      removeDaysOff: (id, index) => calls.current.onRemoveDaysOff?.(id, index),
      leaveTeam: (edit) => calls.current.onLeave?.(edit),
      join: (edit, hours) => calls.current.onJoin?.(edit, hours),
      retry: () => calls.current.onRetryWrite?.(),
      /** "Jan 11 – 15 · 5 days". */
      daysText: (a, b) => {
        const n = workingDayList(a, b, ui.current.model?.workingDays ?? []).length;
        return `${rangeText(a, b)} · ${String(n)} ${n === 1 ? "day" : "days"}`;
      },
    };
  }, [dayAt]);
  // The edits of the bars, behind one object that stays the same: the page makes a new one at every draw.
  const hasSet = bars?.set !== undefined;
  const hasFlush = bars?.flush !== undefined;
  const hasPreview = bars?.preview !== undefined;
  const stableBars = useMemo<BarEdits | undefined>(
    () =>
      editBars.current === undefined
        ? undefined
        : {
            step: (...a) => editBars.current?.step(...a),
            remove: (...a) => editBars.current?.remove(...a),
            drag: (...a) => editBars.current?.drag(...a) ?? 0,
            ...(hasSet
              ? {
                  set: (...a: Parameters<NonNullable<BarEdits["set"]>>) =>
                    editBars.current?.set?.(...a),
                }
              : {}),
            ...(hasFlush ? { flush: (b: BarAddress) => editBars.current?.flush?.(b) } : {}),
            ...(hasPreview
              ? {
                  preview: (...a: Parameters<NonNullable<BarEdits["preview"]>>) =>
                    editBars.current?.preview?.(...a) ?? { targets: [], skipped: [] },
                }
              : {}),
          },
    [bars !== undefined, hasSet, hasFlush, hasPreview],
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

  const target = model.dailyTarget;
  const rootStyle = {
    ["--label-width" as string]: `${String(labelPx)}px`,
    ["--days-width" as string]: `${String(daysW)}px`,
    ["--day-w" as string]: `${String(DAY_W)}px`,
    ["--hs" as string]: `${String(H_CAP / (target * 1.5))}px`,
    ["--target" as string]: String(target),
  };
  cardsOpen.current = aim !== undefined;
  // The repeat shown while the key is held over an activity or a boundary of a writable bar.
  const view =
    held && aim && bars?.preview
      ? (() => {
          const p = bars.preview(aim.bar, aim.activities, aim.day);
          const labels = aim.activities.map((k) => infoOf(model.activities, k).label);
          return {
            aim,
            marks: new Map<string, { kind: "target" } | { kind: "skipped"; reason: string }>([
              ...p.targets.map((b) => [barKey(b), { kind: "target" as const }] as const),
              ...p.skipped.map(
                (k) => [barKey(k.bar), { kind: "skipped" as const, reason: k.reason }] as const,
              ),
            ]),
            text: repeatReadout({
              labels,
              targets: p.targets.length,
              skipped: p.skipped.length,
              ...(aim.sign ? { sign: aim.sign } : {}),
              time,
            }),
          };
        })()
      : undefined;
  const todayX = x(model.today + 0.5);
  const pastW = Math.max(0, x(model.today));

  return (
    <div ref={setRootEl} className={s.root} style={rootStyle}>
      <div className={s.board}>
        {/* Over the content, not in it: the pinned column's edge never moves on screen (as the Sprint timeline's). */}
        <div className={s.edge}>
          <LabelResizer
            width={labelPx}
            defaultWidth={PINNED_MIN_W}
            panelWidth={panelWidth}
            minWidth={PINNED_MIN_W}
            onResize={setLabelW}
            onCommit={(w) => {
              setLabelW(w);
              onLabelWidth?.(w);
            }}
          />
        </div>
        <div className={s.content}>
          <div className={s.axis}>
            <PlannerAxis
              cadences={model.cadences}
              releaseStart={model.from}
              releaseEnd={model.to}
              pxPerWeek={PX_PER_WEEK}
              today={model.today}
              badgesEnd
              clearToday
              exactEnds
              labelWidth={labelPx}
            />
          </div>
          <div className={s.rows}>
            <div className={s.over} aria-hidden>
              {pastW > 0 && <span className={s.past} style={{ width: pastW }} />}
              {/* Only when today is on the board: with no sprint running, the board starts later. */}
              {model.today >= model.from && model.today <= model.to && (
                <NowLine x={todayX} overCards />
              )}
              {model.releaseEnd < model.to && (
                <span className={s.rel} style={{ left: x(model.releaseEnd + 1) }}>
                  <em>{model.releaseName} ends</em>
                </span>
              )}
            </div>
            {model.people.map((person) => {
              const id = person.id;
              const own = (key: string | undefined): boolean => key === id;
              const hoverDay = own(hover?.personId) ? hover?.day : undefined;
              const sel = own(band?.personId) ? band?.index : undefined;
              const personView = personViewOf(view, id);
              return (
                <PersonSection
                  key={id}
                  person={person}
                  model={model}
                  x={x}
                  dayAt={dayAt}
                  fit={fit}
                  h={handlers}
                  readOnly={readOnly}
                  reduceMotion={reduceMotion}
                  bars={stableBars}
                  repeatKey={repeatKey}
                  writeStates={writeStates}
                  hasRetry={onRetryWrite !== undefined}
                  canLeave={onLeave !== undefined}
                  canJoin={onJoin !== undefined}
                  hoverDay={hoverDay}
                  calendarOpen={calendar === id}
                  initialToggled={
                    initialCalendar?.personId === id ? initialCalendar.toggled : undefined
                  }
                  band={sel}
                  bandDrag={own(bandDrag?.personId) ? bandDrag : undefined}
                  anyDrag={bandDrag !== undefined}
                  exact={own(exact?.personId) ? exact : undefined}
                  view={personView}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/** The Members capacity view; the project's time unit (048) reaches every label through a context. */
export function SharedCapacity(props: SharedCapacityProps) {
  const time = props.model?.units?.time ?? unitsOf(undefined).time;
  return (
    <TimeUnit.Provider value={time}>
      <SharedCapacityBoard {...props} />
    </TimeUnit.Provider>
  );
}
