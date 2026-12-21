import {
  createContext,
  Fragment,
  memo,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useMemo,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { dayToIso, parseDay, weekdayOf, type Day } from "../../../core/planner/dates.ts";
import { clampLabelWidth } from "../../../core/timeline/labelWidth.ts";
import type { JoinEdit, LeaveEdit } from "../../../core/planner/people/participation.ts";
import { workingDayList, type Hours } from "../../../core/planner/people/memberEdits.ts";
import { dayX, PINNED_MIN_W } from "../../../core/planner/geometry.ts";
import { AnimatePresence, motion, usePresence, useReducedMotion } from "motion/react-sync";
import { CHILD_GROUP } from "../../motion.tsx";
import { PersonAvatar } from "../Avatar/PersonAvatar.tsx";
import { Button } from "../Button/Button.tsx";
import { DaysOffCalendar } from "../DaysOffCalendar/DaysOffCalendar.tsx";
import { DaysOffPopover } from "../DaysOffCalendar/DaysOffPopover.tsx";
import { LabelResizer } from "../../LabelResizer.tsx";
import { Glyph } from "../icons.tsx";
import { NowLine } from "../PlannerAxis/NowLine.tsx";
import { PlannerAxis, rangeText } from "../PlannerAxis/PlannerAxis.tsx";
import { HoverPopover, POPOVER_WIDTH } from "../Popover/Popover.tsx";
import { Popover, PopoverContent } from "../ui/popover/popover.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import { Hint } from "../Hint/Hint.tsx";
import { TextField } from "../TextField/TextField.tsx";
import { ViewState } from "../ViewState/ViewState.tsx";
import { unitsOf, type CapacityUnits } from "../../../core/planner/people/units.ts";
import { RenderCount } from "../../pageStore.ts";
import { capacityUi, useCapacityUi } from "../../planner/capacityUiStore.ts";
import { cx } from "../cx.ts";
import { activityColor } from "./activityColor.ts";
import {
  calendarMonths,
  exactHours,
  orderedDays,
  parseHours,
  repeatReadout,
  skipText,
  type ExactRow,
  type ActivityInfo,
  type DayBar,
  type OffBand,
  type PersonRow,
  type SharedModel,
  type Segment,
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

/** The header's height scale: 1.5 x the daily target is this many pixels (FR-002); the row is 60 px. */
const H_CAP = 42;
const PX_PER_WEEK = 80;
/** For the page's scroll to today (051/FR-008). */
export const SHARED_PX_PER_WEEK = PX_PER_WEEK;
const DAY_W = PX_PER_WEEK / 7;
/** The width of one character of a segment's label (10.5 px mono) and the segment's padding. */
const CHAR_W = 6.3;
const PAD_W = 6;
/** A boundary handle needs this much of a segment on each side. */
const HANDLE_MIN = 8;

/** A team sprint of a person: the address of a bar. */
export interface BarAddress {
  personId: string;
  teamId: string;
  sprintId: string;
}

/** The other team sprints of a person that take a repeated step, and those skipped with why (FR-009). */
export interface RepeatPreview {
  targets: BarAddress[];
  skipped: { bar: BarAddress; reason: string }[];
}

/**
 * The edits of a bar (FR-006–FR-009); each recomputes that person's sprints only. With `day`, the same step also
 * goes to the person's other team sprints that cover that day (the repeat modifier is held).
 */
export interface BarEdits {
  /** An activity changes by `notches` steps (0.5 h, 0.1 d) (wheel, ↑/↓); at 0 it leaves the sprint. */
  step: (bar: BarAddress, activity: string, notches: number, day?: Day) => void;
  /** The activity leaves the sprint (Delete). */
  remove: (bar: BarAddress, activity: string) => void;
  /** Moves `steps` from `right` to `left` keeping the total, stopped at one step; returns the steps taken. */
  drag: (bar: BarAddress, left: string, right: string, steps: number, day?: Day) => number;
  /** The exact-hours card's Save: the whole list of the sprint (FR-008). */
  set?: (bar: BarAddress, hours: Record<string, number>) => void;
  /** The pointer left the bar or the focus left it: its pending edit (and a repeat's, on the person's other sprints) is written now. */
  flush?: (bar: BarAddress) => void;
  /** The sprints a repeat of `activities` (one for a step, two for a drag) on `day` would reach (FR-009). */
  preview?: (bar: BarAddress, activities: string[], day: Day) => RepeatPreview;
}

/** What the pointer is over while a repeat could apply: the origin, the activities and the day. */
interface RepeatAim {
  bar: BarAddress;
  activities: string[];
  day: Day;
  /** The last step's direction (the readout says + or −). */
  sign?: 1 | -1;
  /** A drag is on: the aim stays. */
  frozen?: boolean;
}

/** The day under `clientX` in a lane or header (it starts at the board's first day). */
const dayInLane = (lane: Element, clientX: number, from: Day): Day =>
  Math.floor(from + ((clientX - lane.getBoundingClientRect().left) * 7) / PX_PER_WEEK);

const barKey = (b: BarAddress): string => `${b.personId}/${b.teamId}/${b.sprintId}`;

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

/** The state of a write that is not done: a quiet mark, an error with its reason, or the value changed meanwhile. */
export interface WriteState {
  state: "writing" | "notSaved" | "conflict";
  message?: string;
}

/** What a disabled control says while the plan is locked (051/FR-013). */
export const LOCKED_TEXT = "Click Edit plan to change capacity";

/** The key of a bar's write state, as the page keeps it (`writeKey`). */
const writeKeyOf = (b: BarAddress): string => `${b.personId}|${b.teamId}|${b.sprintId}`;

/**
 * The mark of a write that is not done (051/FR-012), 14 px: writing is a quiet turning ring; not saved is red, its
 * hover or focus card tells why and offers Retry; changed in Azure DevOps meanwhile is amber with a tooltip.
 */
function WriteMark({
  write,
  onRetry,
  locked,
  side = "right",
}: {
  write: WriteState;
  onRetry?: (() => void) | undefined;
  locked?: boolean | undefined;
  side?: "left" | "right";
}) {
  const wrap = cx(s.mkWrap, side === "left" && s.mkAt);
  const swallow = {
    "data-mark": "",
    onClick: (e: { stopPropagation: () => void }) => e.stopPropagation(),
  };
  // Writing: the bar's animated border says it; no mark.
  if (write.state === "writing") return null;
  if (write.state === "conflict") {
    const text = write.message ?? "Changed in Azure DevOps meanwhile";
    return (
      <b className={wrap} {...swallow}>
        <Hint text={text}>
          <Button variant="raw" ariaLabel={text}>
            <span className={cx(s.mk, s.mkConflict)}>!</span>
          </Button>
        </Hint>
      </b>
    );
  }
  return (
    <HoverPopover
      label="Not saved"
      delay={0}
      minWidth={0}
      align={side === "left" ? "start" : "end"}
      openOnFocus
      content={
        <>
          <span className={s.popTitle}>Not saved</span>
          <span className={s.mkErrText} role="alert">
            {write.message ?? "The edit was not written."}
          </span>
          <span className={s.sub}>
            {locked ? "Click Edit plan, then Retry." : "It is kept here. Refresh drops it."}
          </span>
          <span className={s.actions}>
            <Button
              variant="secondary"
              compact
              icon="refresh"
              disabled={locked === true}
              onClick={onRetry}
            >
              Retry
            </Button>
          </span>
        </>
      }
    >
      <b className={wrap} {...swallow}>
        <Button variant="raw" ariaLabel="Not saved">
          <span className={cx(s.mk, s.mkErr)}>!</span>
        </Button>
      </b>
    </HoverPopover>
  );
}

export interface DaysOffRange {
  start: string;
  end: string;
}

/** The day card's distance from the day it describes (--space-2). */
const CARD_GAP = 8;

/** The project's time unit (048): "h" or "d", and the step of a gesture; the default is hours. */
const TimeUnit = createContext<CapacityUnits["time"]>(unitsOf(undefined).time);

const hText = (h: number): string => String(Math.round(h * 10) / 10);

/** A segment's label by what fits (FR-003, board): "Dev 3" from 46 px, then "3" from 16 px, then none. */
export function segmentLabel(label: string, hours: number, width: number): string {
  const fits = (text: string, least: number): boolean =>
    width >= least && text.length * CHAR_W + PAD_W <= width;
  const short = `${label.slice(0, 3)} ${hText(hours)}`;
  if (label !== "" && fits(short, 46)) return short;
  return fits(hText(hours), 16) ? hText(hours) : "";
}

/** The activity of a key: its label and colour (grey for none). */
function infoOf(
  activities: readonly ActivityInfo[],
  key: string,
): { label: string; colour: string } {
  const a = activities.find((x) => x.key === key);
  return { label: a?.label ?? (key === "" ? "Unassigned" : key), colour: activityColor(a?.colour) };
}

/** A day of the header: the stack of activities, the amber gap under the target, the red top above it, the cut. */
const DayColumn = memo(function DayColumn({
  bar,
  personId,
  target,
  activities,
  x,
  on,
  after,
}: {
  bar: DayBar;
  personId: string;
  target: number;
  activities: readonly ActivityInfo[];
  x: (d: Day) => number;
  on: boolean;
  /** The bar of the working day before: a cut total is written once over a run of equal days. */
  after: DayBar | undefined;
}) {
  const cap = target * 1.5;
  const shown = Math.min(bar.total, cap);
  const cut = bar.total > cap;
  // Past the ceiling the activities shrink to fill it, each keeping its share (the cut and the total say the rest).
  const k = cut ? cap / bar.total : 1;
  let offset = 0;
  return (
    <RenderCount id="Cap.Cell">
      <i
        className={s.col}
        style={{ left: x(bar.day) + 1.5, width: DAY_W - 3 }}
        data-day={bar.day}
        data-person={personId}
      >
        <span className={cx(s.stack, on && s.stackOn)} style={{ ["--t" as string]: shown }}>
          {bar.segments.map((g) => {
            const at = offset;
            offset += g.hours * k;
            return (
              <b
                key={g.key}
                className={s.seg}
                data-activity={g.key}
                style={
                  {
                    ["--o" as string]: at,
                    ["--g" as string]: g.hours * k,
                    ["--c" as string]: infoOf(activities, g.key).colour,
                  } as CSSProperties
                }
              />
            );
          })}
        </span>
        {bar.total > 0 && bar.total < target && (
          <span
            className={s.gap}
            style={{ ["--t" as string]: bar.total, ["--g" as string]: target - bar.total }}
          />
        )}
        {bar.total > target && !cut && (
          <span className={s.excess} style={{ ["--t" as string]: shown }} />
        )}
        {cut && (
          <>
            <span className={s.cut} />
            {(after?.total !== bar.total || after.day !== bar.day - 1) && (
              <em className={s.tot}>{hText(bar.total)}</em>
            )}
          </>
        )}
      </i>
    </RenderCount>
  );
});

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

const round1 = (v: number): number => Math.round(v * 10) / 10;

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

/**
 * The person's day bars as the hours of a gesture draw them (056/D3, FR-005): the written days plus, on the days of
 * each sprint with typed hours, the difference between those and the bar's written ones. A day the sprint does not
 * cover, or that is off for the person or the team, keeps its object.
 */
function withPendingDays(
  person: PersonRow,
  typed: Readonly<Record<string, Readonly<Record<string, number>>>>,
  activities: readonly ActivityInfo[],
): DayBar[] {
  const order = (key: string): number => {
    const i = key === "" ? activities.length : activities.findIndex((a) => a.key === key);
    return i < 0 ? 1e9 : i;
  };
  let days = person.days;
  for (const [key, hours] of Object.entries(typed)) {
    const [teamId, sprintId] = key.split("/");
    const lane = person.lanes.find((l) =>
      l.bars.some((b) => b.teamId === teamId && b.sprintId === sprintId),
    );
    const bar = lane?.bars.find((b) => b.teamId === teamId && b.sprintId === sprintId);
    if (!lane || !bar) continue;
    const was = Object.fromEntries(bar.segments.map((g) => [g.key, g.hours]));
    const delta: Record<string, number> = {};
    for (const k of new Set([...Object.keys(was), ...Object.keys(hours)]))
      if ((hours[k] ?? 0) !== (was[k] ?? 0)) delta[k] = (hours[k] ?? 0) - (was[k] ?? 0);
    if (Object.keys(delta).length === 0) continue;
    days = days.map((d) => {
      if (d.day < bar.start || d.day >= bar.end || d.off) return d;
      if (d.card.teams.some((t) => t.team === lane.team && t.teamOff)) return d;
      const sum: Record<string, number> = Object.fromEntries(
        d.segments.map((g) => [g.key, g.hours]),
      );
      for (const [k, v] of Object.entries(delta)) sum[k] = Math.max(0, (sum[k] ?? 0) + v);
      const segments = Object.entries(sum)
        .filter(([, v]) => v > 0)
        .map(([k, v]) => ({ key: k, hours: round1(v) }))
        .sort((a, b) => order(a.key) - order(b.key));
      return { ...d, segments, total: round1(segments.reduce((n, g) => n + g.hours, 0)) };
    });
  }
  return days;
}

/** The day columns of a person's header: they alone read the hours typed on this person's bars (056/D3). */
const PersonDays = memo(function PersonDays({
  person,
  target,
  activities,
  x,
  hoverDay,
}: {
  person: PersonRow;
  target: number;
  activities: readonly ActivityInfo[];
  x: (d: Day) => number;
  hoverDay: Day | undefined;
}) {
  // The person's own entry of the store: the same object until one of their bars is stepped.
  const typed = useCapacityUi((st) => st.pending[person.id]);
  const days = useMemo(
    () => (typed ? withPendingDays(person, typed, activities) : person.days),
    [person, typed, activities],
  );
  return (
    <>
      {days
        .filter((b) => b.total > 0)
        .map((b, i, drawn) => (
          <DayColumn
            key={b.day}
            bar={b}
            personId={person.id}
            target={target}
            activities={activities}
            x={x}
            on={hoverDay === b.day}
            after={drawn[i - 1]}
          />
        ))}
    </>
  );
});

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

/** The card's name of an activity: "No activity" for the unassigned one. */
const cardLabel = (activities: readonly ActivityInfo[], key: string): string =>
  key === "" ? "No activity" : infoOf(activities, key).label;

/** The blue dot of a row typed on this screen and not applied yet. */
function EditedDot() {
  return <i className={s.editedDot} aria-label="Changed here, not applied yet" />;
}

/**
 * The day card on baby-ui's popover, portalled: a person's section is a stacking context (`contain`), so a card
 * drawn inside it would pass under the sections below. It sits outside the strip, or the strip would get its pointer events.
 */
function DayCard({
  bar,
  strip,
  left,
  width,
  onClose,
  ...content
}: {
  /** The hovered day; none: the card is closed. */
  bar: DayBar | undefined;
  target: number;
  activities: readonly ActivityInfo[];
  /** The person's strip of days, and the day's place in it. */
  strip: RefObject<HTMLDivElement | null>;
  left: number;
  width: number;
  onClose: () => void;
}) {
  // The portal takes its tokens from the nearest themed ancestor (Storybook), else the body.
  const [themed, setThemed] = useState<HTMLElement | null>(null);
  useLayoutEffect(
    () => setThemed(strip.current?.closest<HTMLElement>('[class*="bu-theme-"]') ?? null),
    [strip],
  );
  // The card keeps its last day while it leaves, so it neither empties nor jumps during the exit.
  const last = useRef<{ bar: DayBar; left: number; width: number } | undefined>(undefined);
  if (bar) last.current = { bar, left, width };
  const shown = last.current;
  // Base UI does not animate a popover that mounts already open: the first render is closed.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (bar) setReady(true);
  }, [bar]);
  // A new anchor per day makes the popup move to it.
  const anchor = useMemo(
    () => ({
      getBoundingClientRect: () => {
        const r = strip.current?.getBoundingClientRect();
        return r && shown
          ? new DOMRect(r.left + shown.left, r.top, shown.width, r.height)
          : new DOMRect();
      },
    }),
    [strip, shown?.left, shown?.width],
  );
  if (!shown) return null;
  return (
    <Popover
      open={bar !== undefined && ready}
      onOpenChange={(next, details) => {
        if (!next && details.reason === "escape-key") onClose();
      }}
    >
      <PopoverContent
        anchor={anchor}
        {...(themed ? { container: themed } : {})}
        side="bottom"
        align="start"
        sideOffset={CARD_GAP}
        initialFocus={false}
        finalFocus={false}
        role="status"
        className={s.card}
        style={{ width: POPOVER_WIDTH }}
      >
        <DayCardContent bar={shown.bar} {...content} />
      </PopoverContent>
    </Popover>
  );
}

/**
 * What makes a day (FR-002): the total in hours, a meter against the target with the verdict in words, the
 * activities summed over the teams and the teams summed over activities. Rows never wrap: the full name is the title.
 */
function DayCardContent({
  bar,
  target,
  activities,
}: {
  bar: DayBar;
  target: number;
  activities: readonly ActivityInfo[];
}) {
  const u = useContext(TimeUnit).short;
  if (bar.off)
    return (
      <>
        <div className={s.cardHead}>
          <b>{bar.label}</b>
        </div>
        <div className={s.cardOff}>
          <span className={s.cardEmoji} aria-hidden>
            {"🏖️"}
          </span>
          <span>
            <b className={s.cardStrong}>Day off</b>
            <br />
            <span className={s.cardMuted}>In every team. No capacity expected.</span>
          </span>
        </div>
      </>
    );
  const cap = target * 1.5;
  const pct = (h: number): string => `${String((Math.min(Math.max(h, 0), cap) / cap) * 100)}%`;
  const diff = Math.round((bar.total - target) * 10) / 10;
  // Past 1.5 × the target the meter is full: the activities shrink in proportion and a cut marks the end.
  const cut = bar.total > cap;
  const k = cut ? cap / bar.total : 1;
  const { card } = bar;
  const empty = card.activities.length === 0 && card.teams.length === 0;
  const anyEdited = card.activities.some((g) => g.edited) || card.teams.some((r) => r.edited);
  return (
    <>
      <div className={s.cardHead}>
        <b>{bar.label}</b>
        <span className={s.cardTotal}>{`${hText(bar.total)} ${u}`}</span>
      </div>
      <RenderCount id="Cap.Meter">
        <div className={s.meter} aria-hidden>
          {bar.segments.map((g) => (
            <b
              key={g.key}
              className={s.meterSeg}
              style={{ width: pct(g.hours * k), background: infoOf(activities, g.key).colour }}
            />
          ))}
          {cut && <i className={s.meterCut} />}
          <i className={s.meterTarget} style={{ left: pct(target) }} />
          {diff > 0 && (
            <i
              className={s.meterOver}
              style={{ left: pct(target), width: pct(Math.min(bar.total, cap) - target) }}
            />
          )}
          {diff < 0 && (
            <i
              className={s.meterUnder}
              style={{ left: pct(bar.total), width: pct(target - bar.total) }}
            />
          )}
        </div>
      </RenderCount>
      <div className={cx(s.cardVerdict, diff > 0 ? s.so : diff < 0 ? s.su : s.ok)}>
        {diff > 0
          ? `${hText(diff)} ${u} over the ${hText(target)} ${u} target`
          : diff < 0
            ? `${hText(-diff)} ${u} under the ${hText(target)} ${u} target`
            : `On the ${hText(target)} ${u} target`}
      </div>
      {empty ? (
        <div className={s.cardMuted}>No capacity declared in any team for this day.</div>
      ) : (
        <>
          <div className={s.cardSection}>
            <span className={s.cardLabel}>Activities</span>
            <div className={s.cardRows}>
              {card.activities.map((g) => {
                const label = cardLabel(activities, g.key);
                return (
                  <Fragment key={g.key}>
                    <i
                      className={s.swatch}
                      style={{ ["--c" as string]: infoOf(activities, g.key).colour }}
                    />
                    <span className={s.cardName} title={label}>
                      {label}
                    </span>
                    <span className={s.cardHours}>
                      {g.edited && <EditedDot />}
                      {`${hText(g.hours)} ${u}`}
                    </span>
                  </Fragment>
                );
              })}
            </div>
          </div>
          <div className={s.cardSection}>
            <span className={s.cardLabel}>Teams</span>
            <div className={s.cardRows}>
              {card.teams.map((r) => (
                <Fragment key={r.team}>
                  <TeamBadge name={r.team} size="sm" />
                  <span className={s.cardName} title={r.team}>
                    {r.team}
                  </span>
                  <span className={cx(s.cardHours, r.teamOff && s.cardMuted)}>
                    {r.edited && <EditedDot />}
                    {r.teamOff ? "Team day off" : `${hText(r.hours)} ${u}`}
                  </span>
                </Fragment>
              ))}
            </div>
          </div>
          {anyEdited && (
            <div className={s.cardFoot}>
              <EditedDot />
              Changed here, not applied yet
            </div>
          )}
        </>
      )}
    </>
  );
}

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

const OffBandView = memo(function OffBandView({
  band,
  personId,
  x,
  selected,
  dragging,
  onSelect,
  onEdge,
  locked = false,
  write,
  onRetry,
}: {
  band: OffBand;
  personId: string;
  /** Locked: the band reads as it is and cannot be selected (051/FR-013). */
  locked?: boolean;
  write?: WriteState;
  onRetry?: (() => void) | undefined;
  x: (d: Day) => number;
  selected: boolean;
  dragging: boolean;
  onSelect: (personId: string, index: number | undefined) => void;
  onEdge: (e: PointerEvent<HTMLElement>, personId: string, band: OffBand, start: boolean) => void;
}) {
  const style = { left: x(band.start), width: x(band.end) - x(band.start) };
  const editable = band.index !== undefined && !locked;
  const body = (
    <span
      data-keep
      className={cx(
        s.off,
        band.status === "edited" && s.offEd,
        band.status === "removed" && s.offRm,
        selected && s.offOn,
        dragging && s.offBusy,
      )}
      style={style}
      {...(editable
        ? {
            role: "button",
            tabIndex: 0,
            "aria-label": `Days off ${band.title}`,
            "aria-pressed": selected,
            onClick: () => onSelect(personId, band.index),
            onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(personId, band.index);
              }
            },
          }
        : { role: "img", "aria-label": `Days off ${band.title}`, tabIndex: 0 })}
    >
      {band.end - band.start >= 2 && band.status !== "removed" && (
        <span className={s.offBeach} aria-hidden="true">
          {"🏖️"}
        </span>
      )}
      {write ? (
        <WriteMark write={write} onRetry={onRetry} locked={locked} side="left" />
      ) : (
        band.warning && (
          <Hint text={locked ? `${band.title} · ${LOCKED_TEXT}` : band.title}>
            <i className={s.wi} role="img" aria-label={`Problem: ${band.title}`} tabIndex={0}>
              {"⚠"}
            </i>
          </Hint>
        )
      )}
      {selected && (
        <>
          <i
            data-keep
            className={cx(s.hd, s.hl)}
            aria-hidden
            onPointerDown={(e) => onEdge(e, personId, band, true)}
          />
          <i
            data-keep
            className={cx(s.hd, s.hr)}
            aria-hidden
            onPointerDown={(e) => onEdge(e, personId, band, false)}
          />
        </>
      )}
    </span>
  );
  return body;
});

/**
 * The shell of the two editors of the board (a bar's exact hours, a days-off band) on baby-ui's popover, portalled as the
 * day card is. It hangs from an invisible anchor over what it edits; its first field takes the focus. Its parent draws it
 * inside `AnimatePresence`, which keeps it until the popover has left.
 */
function EditorPopover({
  left,
  span,
  width,
  labelledBy,
  className,
  onCancel,
  closeOutside = false,
  onEnter,
  children,
}: {
  /** What it edits, in the row's px. */
  left: number;
  span: number;
  /** The card's width, when it is not the usual one. */
  width?: number;
  labelledBy: string;
  className?: string | undefined;
  /** Esc, and a click outside with `closeOutside`. */
  onCancel: () => void;
  closeOutside?: boolean;
  /** Enter in a field. */
  onEnter?: () => void;
  children: ReactNode;
}) {
  const [present, leave] = usePresence();
  // Base UI does not animate a popover that mounts already open: the first render is closed.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const anchor = useRef<HTMLElement | null>(null);
  const [themed, setThemed] = useState<HTMLElement | null>(null);
  const anchorRef = useCallback((el: HTMLElement | null) => {
    anchor.current = el;
    setThemed(el?.closest<HTMLElement>('[class*="bu-theme-"]') ?? null);
  }, []);
  return (
    <>
      <i ref={anchorRef} className={s.anchor} style={{ left, width: span }} aria-hidden />
      <Popover
        open={present && ready}
        onOpenChangeComplete={(open) => {
          if (!open && !present) leave();
        }}
        onOpenChange={(next, details) => {
          if (next) return;
          if (details.reason === "escape-key") onCancel();
          // A press on a bar opens that bar's own card.
          const on = details.event.target;
          if (
            closeOutside &&
            details.reason === "outside-press" &&
            !(on instanceof Element && on.closest("[data-bar]"))
          )
            onCancel();
        }}
      >
        <PopoverContent
          anchor={anchor}
          {...(themed ? { container: themed } : {})}
          side="bottom"
          align="start"
          sideOffset={4}
          initialFocus={false}
          finalFocus={false}
          aria-labelledby={labelledBy}
          className={cx(s.pop, className)}
          {...(width === undefined ? {} : { style: { width } })}
          onKeyDown={(e) => {
            if (!present) return;
            if (e.key === "Escape") {
              e.stopPropagation();
              onCancel();
            } else if (e.key === "Enter" && onEnter && e.target instanceof HTMLInputElement) {
              e.preventDefault();
              onEnter();
            }
          }}
        >
          {children}
        </PopoverContent>
      </Popover>
    </>
  );
}

/** The small editor of a clicked days-off band: dates, problem, what Apply cuts it into, Remove (T023). */
function OffEditor({
  person,
  band,
  left,
  span,
  onCancel,
  onSave,
  onRemove,
  onCopy,
  locked = false,
}: {
  person: PersonRow;
  band: OffBand;
  left: number;
  span: number;
  /** Copy to the other teams: writes the person's merged ranges (045/FR-011, 051/FR-009). */
  onCopy: (range: { start: string; end: string }) => void;
  locked?: boolean;
  onCancel: () => void;
  onSave: (range: { start: string; end: string }) => void;
  onRemove: () => void;
}) {
  const [start, setStart] = useState(band.from);
  const [end, setEnd] = useState(band.to);
  const title = useId();
  const a = parseDay(start);
  const b = parseDay(end);
  const bad = a === undefined || b === undefined || b < a;
  return (
    <EditorPopover left={left} span={span} labelledBy={title} onCancel={onCancel}>
      <div id={title} className={s.popTitle}>
        {person.name} · days off <span className={cx(s.sub, s.popSub)}>{band.range}</span>
      </div>
      <div className={s.dates}>
        From
        <TextField
          type="date"
          compact
          hideLabel
          label="From"
          className="w-32"
          value={start}
          aria-invalid={a === undefined || (b !== undefined && b < a) || undefined}
          autoFocus
          onChange={(e) => setStart(e.target.value)}
        />
        to
        <TextField
          type="date"
          compact
          hideLabel
          label="To"
          className="w-32"
          value={end}
          aria-invalid={b === undefined || (a !== undefined && b < a) || undefined}
          onChange={(e) => setEnd(e.target.value)}
        />
      </div>
      {bad && <div className={s.err}>The end is before the start.</div>}
      {band.problem && (
        <div className={s.warnText}>
          {"⚠"} {band.problem}
        </div>
      )}
      {band.copyable && (
        <div className={s.actions}>
          <Hint text={locked ? LOCKED_TEXT : "Writes this range to the person's other teams"}>
            <span className={locked ? s.lockedWrap : undefined} tabIndex={locked ? 0 : undefined}>
              <Button
                variant="secondary"
                disabled={locked || bad}
                onClick={() => onCopy({ start: band.from, end: band.to })}
              >
                Copy to the other teams
              </Button>
            </span>
          </Hint>
        </div>
      )}
      {band.cuts && <div className={s.sub}>On Save: {band.cuts}.</div>}
      <div className={s.actions}>
        <span className={s.removeBtn}>
          <Button variant="ghost" icon="trash" onClick={onRemove}>
            Remove
          </Button>
        </span>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="secondary" disabled={bad} onClick={() => onSave({ start, end })}>
          Save
        </Button>
      </div>
    </EditorPopover>
  );
}

/** The exact-hours card's usual width, the step between days in its chart, the room kept for the chart's
 * "8 h" label and what the card adds around the chart (its padding and border, the chart box's padding). */
const EXACT_W = 340;
const DAY_STEP = 14;
const LABEL_ROOM = 26;
const EXACT_CHROME = 2 * 12 + 2 + 2 * 8;

/** What an empty bar's card starts from: the hours of the person's latest earlier sprint in the lane that has some. */
export const prefillOf = (lane: readonly SprintBar[], bar: SprintBar): Segment[] | undefined =>
  bar.empty
    ? lane
        .filter((b) => b.start < bar.start && b.segments.some((g) => g.hours > 0))
        .sort((a, b) => b.start - a.start)[0]?.segments
    : undefined;

/**
 * The exact-hours card of a team sprint's bar (045/FR-008): every activity as a small field (typing adds it, empty or
 * 0 takes it out), the change against what the bar had, and the person's days of the sprint across all teams.
 * Save holds the whole list of the sprint, Cancel or Esc or a click outside closes without a change, Remove user takes
 * the person out of this sprint only. Nothing is written before Save changes.
 */
export function ExactCard({
  person,
  team,
  bar,
  prefill,
  activities,
  workingDays,
  target,
  left,
  span,
  onCancel,
  onRemove,
  onSave,
}: {
  person: PersonRow;
  team: string;
  bar: SprintBar;
  /** An empty bar's fields start from these hours (the previous sprint's); Save still writes them. */
  prefill?: readonly Segment[] | undefined;
  activities: readonly ActivityInfo[];
  workingDays: readonly string[] | undefined;
  target: number;
  /** The bar's place in its lane, in px. */
  left: number;
  span: number;
  onCancel: () => void;
  /** Remove user: the person leaves the team in this sprint only (held until Save changes, like every edit). */
  onRemove?: () => void;
  onSave: (hours: Record<string, number>) => void;
}) {
  const { short: u, long } = useContext(TimeUnit);
  const was = (key: string): number => bar.segments.find((g) => g.key === key)?.hours ?? 0;
  const fields = [
    ...activities.map((a) => ({ key: a.key, label: a.label })),
    ...[...bar.segments, ...(prefill ?? [])]
      .filter((g, i, all) => all.findIndex((o) => o.key === g.key) === i)
      .filter((g) => !activities.some((a) => a.key === g.key))
      .map((g) => ({ key: g.key, label: infoOf(activities, g.key).label })),
  ];
  // The fields start from what the bar has when the card opens; an empty bar's from the previous sprint's.
  const start = (key: string): number =>
    prefill ? (prefill.find((g) => g.key === key)?.hours ?? 0) : was(key);
  const opened = (): Record<string, string> =>
    Object.fromEntries(fields.map((f) => [f.key, start(f.key) > 0 ? hText(start(f.key)) : ""]));
  const [texts, setTexts] = useState<Record<string, string>>(opened);
  const title = useId();
  const rows: ExactRow[] = fields.map((f) => ({
    key: f.key,
    text: (texts[f.key] ?? "").trim() === "" ? "0" : (texts[f.key] ?? ""),
  }));
  const bad = (key: string): boolean =>
    parseHours((texts[key] ?? "").trim() === "" ? "0" : (texts[key] ?? "")) === undefined;
  const hours = exactHours(rows);
  const total = hours ? Object.values(hours).reduce((a, b) => a + b, 0) : 0;
  const days = workingDayList(bar.start, bar.end - 1, workingDays);
  const isOff = (d: Day): boolean =>
    person.off.some((o) => o.status !== "removed" && o.start <= d && d < o.end);
  const shown = days
    .filter((d) => !isOff(d))
    .map((d) => ({
      day: d,
      total: Math.max(
        0,
        (person.days.find((p) => p.day === d)?.total ?? 0) -
          bar.total +
          (hours ? total : bar.total),
      ),
    }));
  /** The week index of each shown day: a small gap between weeks in the chart. */
  const weekOf: number[] = [];
  let week = -1;
  let lastMonday: number | undefined;
  shown.forEach((d) => {
    const monday = d.day - ((weekdayOf(d.day) + 6) % 7);
    if (monday !== lastMonday) week += 1;
    lastMonday = monday;
    weekOf.push(week);
  });
  /** The chart is as wide as the sprint's days (a step each, a small gap between weeks) plus the target label;
   * a long sprint widens the card past its usual 340 px. */
  const chartW =
    Math.round((shown.length + 0.4 * Math.max(0, weekOf[weekOf.length - 1] ?? 0)) * DAY_STEP) +
    LABEL_ROOM;
  const cardW = Math.max(EXACT_W, chartW + EXACT_CHROME);
  return (
    <EditorPopover
      left={left}
      span={span}
      width={cardW}
      labelledBy={title}
      className={s.exact}
      onCancel={onCancel}
      closeOutside
      onEnter={() => hours && onSave(hours)}
    >
      <div id={title} className={s.exactHead}>
        <TeamBadge name={team} />
        {bar.name}
        <span className={s.popSub}>
          {rangeText(bar.start, bar.end - 1)} · {person.name}
        </span>
      </div>
      <div className={s.fg}>
        {fields.map((f, i) => {
          const text = texts[f.key] ?? "";
          const edited =
            (hours?.[f.key] ?? 0) !== was(f.key) || (hours === undefined && bad(f.key));
          return (
            <label key={f.key}>
              <span>{f.label}</span>
              <TextField
                compact
                hideLabel
                label={`${f.label} ${long} per day`}
                className="w-14 font-mono data-[edited]:border-accent"
                data-edited={edited ? "" : undefined}
                inputMode="decimal"
                placeholder="–"
                value={text}
                aria-invalid={bad(f.key) || undefined}
                autoFocus={i === 0}
                onChange={(e) => setTexts((cur) => ({ ...cur, [f.key]: e.target.value }))}
              />
              <span className={s.was}>
                {edited ? (was(f.key) > 0 ? `was ${hText(was(f.key))}` : "was none") : ""}
              </span>
            </label>
          );
        })}
      </div>
      {hours === undefined && <div className={s.err}>Type a number from 0 to 24.</div>}
      <div className={s.sub}>
        {`Hours a day for ${team} in this sprint: `}
        <b className={s.fgv}>{hText(total)}</b>
        {Math.abs(total - bar.total) > 0.001 && ` (was ${hText(bar.total)})`}
      </div>
      <div className={s.dw}>
        <span className={s.sub}>{`${person.name}'s days in this sprint, all teams`}</span>
        <div className={s.dz}>
          <div
            className={s.mc}
            style={{ ["--target" as string]: target, width: chartW }}
            aria-hidden
          >
            <i className={s.l8} data-label={`${hText(target)} ${u}`} />
            {shown.map((d, k) => {
              const t = Math.round(d.total * 10) / 10;
              return (
                <i
                  key={d.day}
                  className={cx(s.mb, t < target && s.mbU, t > target && s.mbO)}
                  data-day={d.day}
                  title={`${rangeText(d.day, d.day)} · ${hText(t)} ${u}`}
                  style={{
                    ["--i" as string]: k + 0.4 * (weekOf[k] ?? 0),
                    ["--t" as string]: t,
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>
      <div className={s.ac}>
        {onRemove && (
          <span
            className={s.dangerBtn}
            title={`Takes ${person.name} out of ${team} in ${bar.name} only: their capacity there goes, other sprints stay. Nothing is written before Save changes.`}
          >
            <Button variant="ghost" icon="trash" onClick={onRemove}>
              Remove user
            </Button>
          </span>
        )}
        <span className={s.spacer} />
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" disabled={!hours} onClick={() => hours && onSave(hours)}>
          Save
        </Button>
      </div>
    </EditorPopover>
  );
}

/** What the colours and marks of the Members capacity view mean; the page places it (a popover under the header). */
export function SharedCapacityLegend({ model }: { model: SharedModel }) {
  const time = model.units?.time ?? unitsOf(undefined).time;
  const u = time.short;
  return (
    <div className={s.legend}>
      {model.activities.map((a) => (
        <span key={a.key}>
          <i className={s.key} style={{ background: activityColor(a.colour) }} />
          {a.label}
        </span>
      ))}
      {model.activities.length > 0 && <span className={s.sep} aria-hidden />}
      <span>
        <i className={cx(s.key, s.underKey)} />
        Under {hText(model.dailyTarget)} {u}: amber gap
      </span>
      <span>
        <i className={cx(s.key, s.overKey)} />
        Over: red top, above the line
      </span>
      <span>
        <i className={cx(s.key, s.offKey)} />
        Days off
      </span>
      <span className={s.sep} aria-hidden />
      <span>
        <i className={cx(s.key, s.editedKey)} />
        Edited, not saved
      </span>
      <span>
        <i className={cx(s.key, s.pastKey)} />
        Past: read-only
      </span>
      <span>
        <span className={s.warnText}>{"⚠"}</span> a problem: hover the icon
      </span>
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
