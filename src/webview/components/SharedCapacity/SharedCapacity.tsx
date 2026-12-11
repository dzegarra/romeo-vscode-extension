import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import type { Cadence } from "../../../core/planner/cadences.ts";
import { dayToIso, parseDay, type Day } from "../../../core/planner/dates.ts";
import { clampLabelWidth } from "../../../core/timeline/labelWidth.ts";
import type { LeaveEdit } from "../../../core/planner/people/participation.ts";
import { workingDayList } from "../../../core/planner/people/memberEdits.ts";
import { dayX, LABEL_W } from "../../../core/planner/geometry.ts";
import { Avatar } from "../Avatar/Avatar.tsx";
import { Button } from "../Button/Button.tsx";
import { DaysOffCalendar } from "../DaysOffCalendar/DaysOffCalendar.tsx";
import { LabelResizer } from "../../LabelResizer.tsx";
import { Glyph } from "../icons.tsx";
import { NowLine } from "../PlannerAxis/NowLine.tsx";
import { PlannerAxis, rangeText } from "../PlannerAxis/PlannerAxis.tsx";
import { HoverPopover } from "../Popover/Popover.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import { Hint } from "../Tooltip/Hint.tsx";
import { ViewState } from "../ViewState/ViewState.tsx";
import { cx } from "../cx.ts";
import { activityColor } from "./activityColor.ts";
import {
  calendarMonths,
  orderedDays,
  type ActivityInfo,
  type DayBar,
  type OffBand,
  type PersonRow,
  type Segment,
  type SharedModel,
  type SprintBar,
  type TeamPart,
} from "./model.ts";
import { NO_WHEEL, isPinch, stepsFromPx, wheelEvent, type WheelState } from "./barGesture.ts";
import s from "./SharedCapacity.module.css";

/** The header's height scale: 1.5 x the daily target is this many pixels (FR-002); the row is 60 px. */
const H_CAP = 42;
const PX_PER_WEEK = 80;
const DAY_W = PX_PER_WEEK / 7;
/** The width of one character of a segment's label (10.5 px mono) and the segment's padding. */
const CHAR_W = 6.3;
const PAD_W = 6;

/** A team sprint of a person: the address of a bar. */
export interface BarAddress {
  personId: string;
  teamId: string;
  sprintId: string;
}

/** The edits of a bar (FR-006, FR-007); each recomputes that person's sprint only. */
export interface BarEdits {
  /** An activity changes by `notches` steps of 0.5 h (wheel, ↑/↓); at 0 it leaves the sprint. */
  step: (bar: BarAddress, activity: string, notches: number) => void;
  /** The activity leaves the sprint (Delete). */
  remove: (bar: BarAddress, activity: string) => void;
  /** Moves `steps` from `right` to `left` keeping the total, stopped at 0.5 h; returns the steps taken. */
  drag: (bar: BarAddress, left: string, right: string, steps: number) => number;
}

export interface SharedCapacityProps {
  /** Edits on the bars (T031); without it the bars are read-only. */
  bars?: BarEdits;
  /** `ready` draws `model`; the other states are the screen's own (reading, nobody to plan, error). */
  state?: "ready" | "reading" | "empty" | "error";
  model?: SharedModel;
  /** The error's text ("Team B · Iteration 14: 503. Nothing was changed."). */
  error?: string;
  onRetry?: () => void;
  /** The people shown open at first (stories). */
  initialOpen?: readonly string[];
  /** The day card shown at first (stories): the person and the day. */
  initialHover?: { personId: string; day: Day };
  /** Leave on a team's lane: the person stops taking part in the team from a sprint on (045/FR-018). */
  onLeave?: (edit: LeaveEdit) => void;
  /** Days off, edited on the person's row (T023, T024): ISO dates, end inclusive. Nothing is written before Apply. */
  onAddDaysOff?: (personId: string, range: DaysOffRange) => void;
  /** An end dragged or new dates typed: the range at `index` of the person's list. */
  onChangeDaysOff?: (personId: string, index: number, range: DaysOffRange) => void;
  onRemoveDaysOff?: (personId: string, index: number) => void;
  /** The width of the people column, px (T025): the screen keeps it while open; `onLabelWidth` tells the end of a drag. */
  labelWidth?: number;
  onLabelWidth?: (width: number) => void;
  /** A days-off band selected at first (stories): its handles and editor. */
  initialBand?: { personId: string; index: number };
  /** A person's calendar popover, open at first (stories), with a range selected or a drag in progress. */
  initialCalendar?: { personId: string; selected?: number; drag?: { from: Day; to: Day } };
}

export interface DaysOffRange {
  start: string;
  end: string;
}

/** "Team A · 2 weeks": the team names and the length of the cadence's first sprint. */
function cadenceText(cadence: Cadence): string {
  const first = cadence.sprints[0];
  const weeks = first ? Math.max(1, Math.round((first.end - first.start + 1) / 7)) : undefined;
  const length = weeks === undefined ? "" : ` · ${String(weeks)} ${weeks === 1 ? "week" : "weeks"}`;
  return `${cadence.teams.join(", ")}${length}`;
}

const hText = (h: number): string => String(Math.round(h * 10) / 10);

/** A segment's label by what fits (FR-003): "Dev 3", then "3", then none. */
export function segmentLabel(label: string, hours: number, width: number): string {
  const fits = (text: string): boolean => text.length * CHAR_W + PAD_W <= width;
  const short = `${label.slice(0, 3)} ${hText(hours)}`;
  if (label !== "" && fits(short)) return short;
  return fits(hText(hours)) ? hText(hours) : "";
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
function DayColumn({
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
  let offset = 0;
  return (
    <i
      className={s.col}
      style={{ left: x(bar.day) + 1.5, width: DAY_W - 3 }}
      data-day={bar.day}
      data-person={personId}
    >
      <span className={cx(s.stack, on && s.stackOn)} style={{ ["--t" as string]: shown }}>
        {bar.segments.map((g) => {
          const at = offset;
          offset += g.hours;
          return (
            <b
              key={g.key}
              className={s.seg}
              data-activity={g.key}
              style={
                {
                  ["--o" as string]: at,
                  ["--g" as string]: g.hours,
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
  );
}

/** A team sprint's bar in its lane: activities in proportion, a state, and an address for each piece (T031). */
function SprintBarView({
  bar,
  personId,
  activities,
  x,
  edit,
}: {
  bar: SprintBar;
  personId: string;
  activities: readonly ActivityInfo[];
  x: (d: Day) => number;
  edit: BarEdits | undefined;
}) {
  const width = x(bar.end) - x(bar.start) - 4;
  const address = { "data-person": personId, "data-team": bar.teamId, "data-sprint": bar.sprintId };
  const id = { personId, teamId: bar.teamId, sprintId: bar.sprintId };
  const writable = edit !== undefined && !bar.past && !bar.empty;
  const [picked, setPicked] = useState<string | undefined>();
  const current = bar.segments.find((g) => g.key === picked) ?? bar.segments[0];
  const pxPerHour = bar.total > 0 ? (width - bar.segments.length + 1) / bar.total : 0;
  const drag = useRef<{ x: number; applied: number } | undefined>(undefined);
  const onBarKey = (e: KeyboardEvent<HTMLElement>): void => {
    if (!writable || !current || e.altKey || e.ctrlKey || e.metaKey) return;
    const at = bar.segments.indexOf(current);
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      const next = bar.segments[at + (e.key === "ArrowLeft" ? -1 : 1)];
      if (next) setPicked(next.key);
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      edit.step(id, current.key, e.key === "ArrowUp" ? 1 : -1);
    } else if (e.key === "Delete") {
      edit.remove(id, current.key);
    } else return;
    e.preventDefault();
  };
  let before = 0;
  return (
    <span
      className={cx(s.sb, bar.edited && s.edt, bar.past && s.pastBar, bar.empty && s.noHours)}
      style={{ left: x(bar.start) + 2, width }}
      title={bar.title}
      data-bar=""
      data-writable={writable ? "" : undefined}
      tabIndex={writable ? 0 : undefined}
      onKeyDown={onBarKey}
      {...address}
    >
      {bar.past && (
        <b className={s.lk} aria-label="Past: read-only" role="img">
          <Glyph name="lock" />
        </b>
      )}
      {bar.empty ? (
        <span className={s.add}>Add hours…</span>
      ) : (
        bar.segments.map((g, i) => {
          const info = infoOf(activities, g.key);
          const segW = ((width - bar.segments.length + 1) * g.hours) / bar.total;
          const next = bar.segments[i + 1];
          const at = (before += g.hours) / bar.total;
          return (
            <span key={g.key} className={s.cell} style={{ flex: g.hours }}>
              <i
                className={s.part}
                style={{ ["--c" as string]: info.colour }}
                title={
                  writable
                    ? `${info.label} ${hText(g.hours)} h/day · scroll to change`
                    : `${info.label} ${hText(g.hours)}`
                }
                data-activity={g.key}
                data-picked={writable && current?.key === g.key ? "" : undefined}
                {...address}
              >
                {segmentLabel(info.label, g.hours, segW)}
              </i>
              {next && (
                <b
                  className={s.cutAt}
                  style={{ left: `${String(at * 100)}%` }}
                  data-boundary=""
                  data-before={g.key}
                  data-after={next.key}
                  {...address}
                  {...(writable
                    ? {
                        role: "separator",
                        "aria-orientation": "vertical" as const,
                        "aria-label": `Move hours between ${info.label} and ${infoOf(activities, next.key).label}`,
                        "aria-valuenow": g.hours,
                        tabIndex: 0,
                        onPointerDown: (e: PointerEvent<HTMLElement>) => {
                          if (e.button !== 0) return;
                          e.stopPropagation();
                          e.currentTarget.setPointerCapture(e.pointerId);
                          drag.current = { x: e.clientX, applied: 0 };
                        },
                        onPointerMove: (e: PointerEvent<HTMLElement>) => {
                          const d = drag.current;
                          if (!d) return;
                          const delta = stepsFromPx(e.clientX - d.x, pxPerHour) - d.applied;
                          if (delta !== 0) d.applied += edit.drag(id, g.key, next.key, delta);
                        },
                        onPointerUp: () => {
                          drag.current = undefined;
                        },
                        onPointerCancel: () => {
                          drag.current = undefined;
                        },
                        onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
                          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                          e.preventDefault();
                          e.stopPropagation();
                          edit.drag(id, g.key, next.key, e.key === "ArrowRight" ? 1 : -1);
                        },
                      }
                    : { "aria-hidden": true })}
                />
              )}
            </span>
          );
        })
      )}
    </span>
  );
}

/** What makes a day: per team sprint and activity, the hours and the total (FR-002). */
function DayCard({
  bar,
  target,
  activities,
  left,
}: {
  bar: DayBar;
  target: number;
  activities: readonly ActivityInfo[];
  left: number;
}) {
  const diff = Math.round((bar.total - target) * 10) / 10;
  return (
    <div className={s.card} role="status" style={{ left }}>
      <div className={s.cardHead}>
        <b>{bar.label}</b>
        {diff > 0 ? (
          <span
            className={s.so}
          >{`▲ ${hText(bar.total)} h · ${hText(diff)} over ${hText(target)}`}</span>
        ) : diff < 0 ? (
          <span
            className={s.su}
          >{`▽ ${hText(bar.total)} h · ${hText(-diff)} under ${hText(target)}`}</span>
        ) : (
          <span>{`${hText(bar.total)} h`}</span>
        )}
      </div>
      {bar.card.map((r) => (
        <span key={`${r.team}${r.sprint}`} className={s.cardRow}>
          <TeamBadge name={r.team} />
          <span>{r.sprint}</span>
          <span className={r.edited ? s.edited : undefined}>
            {r.teamOff ? (
              <span className={s.sub}>–</span>
            ) : (
              r.segments.map((g: Segment, i) => (
                <span key={g.key}>
                  {i > 0 && ", "}
                  <i
                    className={s.dot}
                    style={{ ["--c" as string]: infoOf(activities, g.key).colour }}
                  />
                  {infoOf(activities, g.key).label} {hText(g.hours)}
                </span>
              ))
            )}
            {r.edited && " · edited"}
          </span>
          <b>{hText(r.hours)}</b>
        </span>
      ))}
    </div>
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

/**
 * The Members capacity view (045/FR-001–FR-005, FR-015, FR-016, FR-020): one sprint ruler per team cadence; per person
 * a header of day bars stacked by activity against the daily target; opened, one lane per team with a bar per team
 * sprint split by activity. Hovering a day opens its card. Holes and days off are drawn on the header. Draws what
 * `buildSharedModel` made; the editing on the bars is `useSharedCapacity`'s (T031).
 */
export function SharedCapacity({
  bars,
  state = "ready",
  model,
  error,
  onRetry,
  initialOpen = [],
  initialHover,
  onLeave,
  onAddDaysOff,
  onChangeDaysOff,
  onRemoveDaysOff,
  labelWidth,
  onLabelWidth,
  initialBand,
  initialCalendar,
}: SharedCapacityProps) {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(initialOpen));
  const [hover, setHover] = useState<{ personId: string; day: Day } | undefined>(initialHover);
  const [band, setBand] = useState<BandSel | undefined>(initialBand);
  const [bandDrag, setBandDrag] = useState<BandDrag | undefined>();
  const [calendar, setCalendar] = useState<string | undefined>(initialCalendar?.personId);
  // The people column: its width while the pointer drags, the panel it is clamped to.
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const [panelWidth, setPanelWidth] = useState(() => window.innerWidth);
  const [labelW, setLabelW] = useState(labelWidth ?? LABEL_W);
  useEffect(() => setLabelW(labelWidth ?? LABEL_W), [labelWidth]);
  useEffect(() => {
    const el = rootEl;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setPanelWidth(el.clientWidth || window.innerWidth));
    ro.observe(el);
    setPanelWidth(el.clientWidth || window.innerWidth);
    return () => ro.disconnect();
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
      // A pinch or Ctrl + wheel over a bar does not zoom the page; over anything else it is not ours.
      if (ctrl && overBar) e.preventDefault();
      const writable = part?.closest("[data-writable]") != null;
      const out = wheelEvent(wheel.current.state, {
        at: e.timeStamp,
        deltaX: e.deltaX,
        deltaY: e.deltaY,
        deltaMode: e.deltaMode,
        shift: e.shiftKey,
        ctrl: ctrl || isPinch({ ctrl: e.ctrlKey, deltaY: e.deltaY }),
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
      if (out.notches !== 0) editBars.current?.step(target[0], target[1], out.notches);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [rootEl]);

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
  const target = model.dailyTarget;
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
  /** The press on an end handle of a days-off band. */
  const pressEdge = (
    e: PointerEvent<HTMLElement>,
    person: PersonRow,
    b: OffBand,
    start: boolean,
  ) => {
    const dy = e.currentTarget.closest<HTMLElement>("[data-dy]");
    if (e.button !== 0 || !dy || b.index === undefined) return;
    e.stopPropagation();
    dy.setPointerCapture(e.pointerId);
    setBandDrag({
      personId: person.id,
      index: b.index,
      fixed: start ? b.end - 1 : b.start,
      day: start ? b.start : b.end - 1,
      was: [b.start, b.end - 1],
    });
  };
  const move = (e: PointerEvent<HTMLElement>, person: PersonRow): void => {
    const day = dayAt(e.currentTarget, e.clientX);
    if (bandDrag && bandDrag.day !== day) setBandDrag({ ...bandDrag, day });
    if (bandDrag) return;
    const over = person.days.some((b) => b.day === day);
    if (over && (hover?.personId !== person.id || hover.day !== day))
      setHover({ personId: person.id, day });
    if (!over && hover) setHover(undefined);
  };
  const release = (person: PersonRow): void => {
    if (!bandDrag) return;
    const { first, last } = orderedDays(bandDrag.fixed, bandDrag.day);
    setBandDrag(undefined);
    if (first !== bandDrag.was[0] || last !== bandDrag.was[1])
      onChangeDaysOff?.(person.id, bandDrag.index, { start: dayToIso(first), end: dayToIso(last) });
    setBand(undefined);
  };
  /** ← and → on the focused header move the card from day to day. */
  const keys = (e: KeyboardEvent<HTMLElement>, person: PersonRow): void => {
    if (e.key === "Escape") return setHover(undefined);
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const at =
      hover?.personId === person.id ? person.days.findIndex((b) => b.day === hover.day) : -1;
    const next =
      e.key === "ArrowRight"
        ? person.days[at + 1]
        : person.days[at < 0 ? person.days.length - 1 : at - 1];
    if (next) setHover({ personId: person.id, day: next.day });
  };
  /** "Jan 11 – 15 · 5 days". */
  const daysText = (a: Day, b: Day): string => {
    const n = workingDayList(a, b, model.workingDays).length;
    return `${rangeText(a, b)} · ${String(n)} ${n === 1 ? "day" : "days"}`;
  };

  const labelPx = clampLabelWidth(labelW, panelWidth);
  const rootStyle = {
    ["--label-width" as string]: `${String(labelPx)}px`,
    ["--days-width" as string]: `${String(daysW)}px`,
    ["--day-w" as string]: `${String(DAY_W)}px`,
    ["--hs" as string]: `${String(H_CAP / (target * 1.5))}px`,
    ["--target" as string]: String(target),
  };
  /** A card's left, kept inside the part of the days area that is on screen (the scroll container's view). */
  const fit = (left: number, cardW: number): number => {
    let el = rootEl?.parentElement ?? null;
    while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowX)) el = el.parentElement;
    const right = el ? el.scrollLeft + el.clientWidth - labelPx : daysW;
    return Math.max(0, Math.min(left, Math.min(daysW, right) - cardW - 8));
  };
  const todayX = x(model.today + 0.5);
  const pastW = Math.max(0, x(model.today));

  return (
    <div ref={setRootEl} className={s.root} style={rootStyle}>
      <div className={s.legend} aria-label="Legend">
        {model.activities.map((a) => (
          <span key={a.key}>
            <i className={s.key} style={{ background: activityColor(a.colour) }} />
            {a.label}
          </span>
        ))}
        {model.activities.length > 0 && <span className={s.sep} aria-hidden />}
        <span>
          <i className={cx(s.key, s.underKey)} />
          Under {hText(target)} h: amber gap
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
          Edited, not applied
        </span>
        <span>
          <i className={cx(s.key, s.pastKey)} />
          Past: read-only
        </span>
        <span>
          <i className={cx(s.key, s.holeKey)} />
          No hours
        </span>
        <span>
          <span className={s.warnText}>{"⚠"}</span> a problem: hover the icon
        </span>
      </div>
      <div className={s.board}>
        {/* Over the content, not in it: the pinned column's edge never moves on screen (as the Sprint timeline's). */}
        <div className={s.edge}>
          <LabelResizer
            width={labelPx}
            defaultWidth={LABEL_W}
            panelWidth={panelWidth}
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
              cadenceText={cadenceText}
              clearToday
              exactEnds
              labelWidth={labelPx}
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
              const hovered =
                hover?.personId === person.id
                  ? person.days.find((b) => b.day === hover.day)
                  : undefined;
              return (
                <div key={person.id} className={cx(s.person, isOpen && s.opened)}>
                  <div className={s.row}>
                    <div className={s.lb}>
                      <button
                        type="button"
                        className={s.who}
                        aria-expanded={isOpen}
                        aria-label={`${person.name}: ${isOpen ? "hide" : "show"} teams`}
                        onClick={() => toggle(person.id)}
                      >
                        <Avatar name={person.name} size="md" card={false} />
                        <span className={s.name}>
                          <span className={s.nameText}>{person.name}</span>
                          <span className={s.meta}>
                            {person.teams.map((t) => (
                              <TeamBadge key={t} name={t} size="sm" />
                            ))}
                            {person.over > 0 && (
                              <small
                                className={s.so}
                                title={`${String(person.over)} days over ${hText(target)} h`}
                              >{`▲ ${String(person.over)}`}</small>
                            )}
                            {person.under > 0 && (
                              <small
                                className={s.su}
                                title={`${String(person.under)} days under ${hText(target)} h`}
                              >{`▽ ${String(person.under)}`}</small>
                            )}
                          </span>
                        </span>
                      </button>
                      <span className={s.teams}>
                        <Button
                          variant="icon"
                          icon="days-off"
                          label="Days off…"
                          expanded={calendar === person.id}
                          onClick={() =>
                            setCalendar(calendar === person.id ? undefined : person.id)
                          }
                        />
                        <Glyph name={isOpen ? "chevron-down" : "chevron-right"} />
                      </span>
                    </div>
                    <div
                      className={s.dy}
                      role="group"
                      tabIndex={0}
                      data-dy
                      aria-label={`${person.name}: hours per day, against ${hText(target)} h`}
                      onPointerMove={(e) => move(e, person)}
                      onPointerLeave={() => !bandDrag && setHover(undefined)}
                      onPointerUp={() => release(person)}
                      onPointerCancel={() => setBandDrag(undefined)}
                      onKeyDown={(e) => keys(e, person)}
                      onBlur={() => setHover(undefined)}
                    >
                      <i className={s.target} aria-hidden>
                        <em>{`${hText(target)} h`}</em>
                      </i>
                      {person.days.map((b, i) => (
                        <DayColumn
                          key={b.day}
                          bar={b}
                          personId={person.id}
                          target={target}
                          activities={model.activities}
                          x={x}
                          on={hovered?.day === b.day}
                          after={person.days[i - 1]}
                        />
                      ))}
                      {person.off.map((o) => (
                        <OffBandView
                          key={`${String(o.start)}${o.status ?? ""}`}
                          band={o}
                          x={x}
                          selected={band?.personId === person.id && band.index === o.index}
                          dragging={bandDrag !== undefined}
                          onSelect={() => {
                            if (o.index === undefined) return;
                            setBand(
                              band?.personId === person.id && band.index === o.index
                                ? undefined
                                : { personId: person.id, index: o.index },
                            );
                          }}
                          onEdge={(e, start) => pressEdge(e, person, o, start)}
                        />
                      ))}
                      {person.holes.map((h) => {
                        const w = x(h.end) - x(h.start);
                        return (
                          <span
                            key={h.start}
                            className={cx(s.hole, w < 110 && s.holeGlyph)}
                            style={{ left: x(h.start), width: w }}
                            title={h.text}
                          >
                            {"⚠"}
                            {w >= 110 && <span className={s.holeText}>{h.text}</span>}
                          </span>
                        );
                      })}
                      {bandDrag?.personId === person.id && (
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
                              return daysText(first, last);
                            })()}
                          </span>
                        </span>
                      )}
                      {hovered && (
                        <DayCard
                          bar={hovered}
                          target={target}
                          activities={model.activities}
                          left={fit(x(hovered.day) + 16, 340)}
                        />
                      )}
                      {band?.personId === person.id &&
                        !bandDrag &&
                        person.off.find((o) => o.index === band.index) && (
                          <OffEditor
                            key={`${String(band.index)}${person.off.find((o) => o.index === band.index)?.from ?? ""}`}
                            person={person}
                            band={person.off.find((o) => o.index === band.index) as OffBand}
                            left={fit(
                              x(person.off.find((o) => o.index === band.index)?.start ?? 0),
                              330,
                            )}
                            onCancel={() => setBand(undefined)}
                            onSave={(range) => {
                              onChangeDaysOff?.(person.id, band.index, range);
                              setBand(undefined);
                            }}
                            onRemove={() => {
                              onRemoveDaysOff?.(person.id, band.index);
                              setBand(undefined);
                            }}
                          />
                        )}
                    </div>
                    {calendar === person.id && (
                      <div className={s.calPop}>
                        <DaysOffCalendar
                          person={person.name}
                          span={`${rangeText(Math.max(model.from, model.today), model.to)}, all teams`}
                          months={calendarMonths({
                            from: model.from,
                            to: model.to,
                            today: model.today,
                            bands: person.off,
                          })}
                          bands={person.off}
                          daysText={(b) => daysText(b.start, b.end - 1).split(" · ")[1] ?? ""}
                          {...(initialCalendar?.personId === person.id &&
                          initialCalendar.selected !== undefined
                            ? { initialSelected: initialCalendar.selected }
                            : {})}
                          {...(initialCalendar?.personId === person.id && initialCalendar.drag
                            ? { initialDrag: initialCalendar.drag }
                            : {})}
                          onAdd={(r) => onAddDaysOff?.(person.id, r)}
                          onChange={(index, r) => onChangeDaysOff?.(person.id, index, r)}
                          onRemove={(index) => onRemoveDaysOff?.(person.id, index)}
                          onDone={() => setCalendar(undefined)}
                        />
                      </div>
                    )}
                  </div>
                  {isOpen &&
                    person.lanes.map((lane) => (
                      <div key={lane.teamId} className={cx(s.row, s.lane)}>
                        <div className={cx(s.lb, s.subLb, s.laneLb)} title={lane.part?.notIn}>
                          <TeamBadge name={lane.team} />
                          <span className={s.laneName}>{lane.team}</span>
                          {lane.part && lane.part.taking.length > 0 && (
                            <LeaveMenu
                              person={person}
                              part={lane.part}
                              onLeave={(fromSprintId) =>
                                onLeave?.({
                                  personId: person.id,
                                  teamId: lane.part?.teamId ?? lane.teamId,
                                  fromSprintId,
                                })
                              }
                            />
                          )}
                          {lane.part?.notIn && <span className={s.notIn}>{lane.part.notIn}</span>}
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
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                </div>
              );
            })}
          </div>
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

function OffBandView({
  band,
  x,
  selected,
  dragging,
  onSelect,
  onEdge,
}: {
  band: OffBand;
  x: (d: Day) => number;
  selected: boolean;
  dragging: boolean;
  onSelect: () => void;
  onEdge: (e: PointerEvent<HTMLElement>, start: boolean) => void;
}) {
  const style = { left: x(band.start), width: x(band.end) - x(band.start) };
  const editable = band.index !== undefined;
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
            onClick: onSelect,
            onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect();
              }
            },
          }
        : { role: "img", "aria-label": `Days off ${band.title}`, tabIndex: 0 })}
    >
      {band.warning && (
        <Hint text={band.title}>
          <i className={s.wi} role="img" aria-label={`Problem: ${band.title}`} tabIndex={0}>
            {"⚠"}
          </i>
        </Hint>
      )}
      {selected && (
        <>
          <i
            data-keep
            className={cx(s.hd, s.hl)}
            aria-hidden
            onPointerDown={(e) => onEdge(e, true)}
          />
          <i
            data-keep
            className={cx(s.hd, s.hr)}
            aria-hidden
            onPointerDown={(e) => onEdge(e, false)}
          />
        </>
      )}
    </span>
  );
  return band.warning ? body : <Hint text={band.title}>{body}</Hint>;
}

/** The small editor of a clicked days-off band: dates, problem, what Apply cuts it into, Remove (T023). */
function OffEditor({
  person,
  band,
  left,
  onCancel,
  onSave,
  onRemove,
}: {
  person: PersonRow;
  band: OffBand;
  left: number;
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
        {person.name} · days off <span className={cx(s.sub, s.popSub)}>{band.range}</span>
      </div>
      <div className={s.dates}>
        From
        <input
          type="date"
          className={cx(s.input, s.date)}
          value={start}
          aria-label="From"
          aria-invalid={a === undefined || (b !== undefined && b < a) || undefined}
          autoFocus
          onChange={(e) => setStart(e.target.value)}
        />
        to
        <input
          type="date"
          className={cx(s.input, s.date)}
          value={end}
          aria-label="To"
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
      {band.cuts && <div className={s.sub}>On Apply: {band.cuts}. Nothing is written before.</div>}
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
    </div>
  );
}
