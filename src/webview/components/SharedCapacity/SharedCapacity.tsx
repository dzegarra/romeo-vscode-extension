import { LABEL_EDGE } from "../../useLiveLabelWidth.ts";
import { useCallback, useLayoutEffect, useRef, useMemo, useState, type ReactNode } from "react";
import { type Day } from "../../../core/planner/dates.ts";
import type { JoinEdit, LeaveEdit } from "../../../core/planner/people/participation.ts";
import { type Hours } from "../../../core/planner/people/memberEdits.ts";
import { dayX, PINNED_MIN_W, TEAM_COL_W } from "../../../core/planner/geometry.ts";
import { useReducedMotion } from "motion/react-sync";
import { LabelResizer } from "../../LabelResizer.tsx";
import { BOARD_ZOOM } from "../../../core/board/timeScale.ts";
import { BoardAxis, boardAxisHeight, type AxisRange } from "../BoardAxis/BoardAxis.tsx";
import { NowLine } from "../BoardAxis/NowLine.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import type { Density } from "../DensityToggle/DensityToggle.tsx";
import { ViewState } from "../ViewState/ViewState.tsx";
import type { CalendarDaysOffData } from "../CalendarDaysOff/types.ts";
import { unitsOf } from "../../../core/planner/people/units.ts";
import { capacityUi } from "../../planner/capacityUiStore.ts";
import { repeatReadout, type SharedModel } from "./model.ts";
import { type RepeatKey } from "./barGesture.ts";
import s from "./SharedCapacity.module.css";
import { useBoardLayout } from "./useBoardLayout.ts";
import { useBoardScale } from "./useBoardScale.ts";
import { useRepeatAim } from "./useRepeatAim.ts";
import { useOwnRow } from "./ownRow.tsx";
import { useWheelEdit } from "./useWheelEdit.ts";
import { useSectionHandlers } from "./useSectionHandlers.ts";
import { PersonSection, personViewOf } from "./PersonSection.tsx";
import {
  H_CAP,
  type LaneGrid,
  type BarAddress,
  type BarEdits,
  barKey,
  type WriteState,
  type DaysOffRange,
  TimeUnit,
  infoOf,
} from "./shared.ts";

export interface SharedCapacityProps {
  /** The controls in the corner of the axis (`BoardCorner`). */
  corner?: ReactNode;
  /** `compact`: a person's day bars row is 36 px, and a folded person is one line. */
  density?: Density;
  /** Edits on the bars (T031); without it the bars are read-only. */
  bars?: BarEdits;
  /** The zoom, px per day (default `BOARD_ZOOM.capacityPlanner.default`). */
  pxPerDay?: number;
  /** Where now is (`nowPosition`): the line. Default the middle of today. */
  now?: number;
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
  /** The signed-in user's person id: the row the calendar (061) belongs to. */
  me?: string;
  /** The differences with the user's calendar, while one is connected: their marks and list on the `me` row. */
  calendar?: CalendarDaysOffData | undefined;
  /** The calendar list is open (the footer note opens it); without it the view keeps it. */
  calendarListOpen?: boolean;
  onCalendarListOpen?: (open: boolean) => void;
  /** No calendar connected: "Compare with my calendar…" in the `me` row's days-off calendar (061/FR-001). */
  onCompareCalendar?: (() => void) | undefined;
  /** The repeat shown at first (stories): the key is held over this activity on this day. */
  initialAim?: { bar: BarAddress; activities: string[]; day: Day; sign?: 1 | -1 };
}

/** The release's end: a mark in the axis's date row (the day after its last). */
const releaseMarks = (model: SharedModel): AxisRange[] =>
  model.releaseEnd < model.to
    ? [
        {
          kind: "mark",
          day: model.releaseEnd + 1,
          text: "Release ends",
          title: `${model.releaseName} ends`,
        },
      ]
    : [];

/**
 * The Members capacity view (045/FR-001–FR-005, FR-015, FR-016, FR-020): one sprint ruler per team cadence; per person
 * a header of day bars stacked by activity against the daily target; opened, one lane per team with a bar per team
 * sprint split by activity. Hovering a day opens its card. Holes and days off are drawn on the header. Draws what
 * `buildSharedModel` made; the editing on the bars is `useSharedCapacity`'s (T031).
 */
function SharedCapacityBoard({
  bars,
  pxPerDay = BOARD_ZOOM.capacityPlanner.default,
  now: nowAt,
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
  onLeave,
  onJoin,
  labelWidth,
  onLabelWidth,
  initialCalendar,
  initialAim,
  corner,
  density = "normal",
  me,
  ...rest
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
  const repeatKey: RepeatKey = model?.repeatModifier ?? "ctrl";
  const live = useRef({ key: repeatKey, from: model?.from ?? 0, pxPerDay });
  live.current = { key: repeatKey, from: model?.from ?? 0, pxPerDay };
  const editBars = useRef(bars);
  editBars.current = bars;
  // Only the first day matters: a person's change leaves `x`, and so every section's props, as they were (056/D5).
  const modelFrom = model?.from;
  const x = useCallback(
    (day: Day): number => (modelFrom !== undefined ? dayX(day, modelFrom, pxPerDay * 7) : 0),
    [modelFrom, pxPerDay],
  );
  const { scale, axisRows, grid } = useBoardScale(model, pxPerDay);
  const layout = useBoardLayout(model, labelWidth, x);
  const { rootEl, labelPx, daysW, scroller, cardsOpen, fit } = layout;
  const { aim, setAim, held } = useRepeatAim(rootEl, live, initialAim);
  useWheelEdit(rootEl, live, editBars, setAim);
  const { hover, band, bandDrag, calendar, exact, handlers, dayAt } = useSectionHandlers(
    { model, openMembers, initialCalendar, onLeave, onJoin, onRetryWrite, onOpenMembers, ...rest },
    scroller,
    setAim,
  );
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
  const myRow = useOwnRow(rest);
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
    // The pinned width is the person's cell and the row labels: the resize moves the labels' part.
    ["--label-width" as string]: `${String(layout.settledPx - TEAM_COL_W)}px`,
    ["--section-col" as string]: `${String(TEAM_COL_W)}px`,
    ["--axis-height" as string]: `${String(scale ? boardAxisHeight(axisRows, scale.precision) : 0)}px`,
    ["--days-width" as string]: `${String(daysW)}px`,
    ["--day-w" as string]: `${String(pxPerDay)}px`,
    ["--hs" as string]: `${String(H_CAP[density] / (target * 1.5))}px`,
    ["--hcap" as string]: `${String(H_CAP[density])}px`,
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
  const now = nowAt ?? model.today + 0.5;
  const todayX = x(now);
  const marks = releaseMarks(model);

  return (
    <div
      ref={layout.setRootEl}
      className={s.root}
      style={rootStyle}
      {...layout.liveBoard}
      data-density={density}
    >
      <div className={s.board} {...LABEL_EDGE}>
        {/* Over the content, not in it: the pinned column's edge never moves on screen (as the Sprint timeline's). */}
        <div className={s.edge}>
          <LabelResizer
            width={labelPx}
            defaultWidth={PINNED_MIN_W}
            panelWidth={layout.panelWidth}
            minWidth={PINNED_MIN_W}
            onResize={layout.setLabelW}
            onCommit={(w) => {
              layout.settleLabelW(w);
              onLabelWidth?.(w);
            }}
          />
        </div>
        <div className={s.content} {...LABEL_EDGE}>
          <div className={s.axis}>
            {scale && (
              <BoardAxis
                scale={scale}
                rows={axisRows}
                labelWidth={labelPx}
                today={model.today}
                now={now}
                ranges={marks}
                {...(corner ? { dateSlot: corner } : {})}
                rowSlot={(row) => row.teams.map((name) => <TeamBadge key={name} name={name} />)}
              />
            )}
          </div>
          <div className={s.rows}>
            <div className={s.over} aria-hidden {...LABEL_EDGE}>
              {/* Only when today is on the board: with no sprint running, the board starts later. */}
              {model.today >= model.from && model.today <= model.to && <NowLine x={todayX} lanes />}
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
                  density={density}
                  x={x}
                  grid={grid as LaneGrid}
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
                  {...(id === me ? myRow : {})}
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
