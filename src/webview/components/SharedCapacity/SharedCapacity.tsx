import { useCallback, useEffect, useLayoutEffect, useRef, useMemo, useState } from "react";
import { dayToIso, type Day } from "../../../core/planner/dates.ts";
import { clampLabelWidth } from "../../../core/timeline/labelWidth.ts";
import type { JoinEdit, LeaveEdit } from "../../../core/planner/people/participation.ts";
import { workingDayList, type Hours } from "../../../core/planner/people/memberEdits.ts";
import { dayX, PINNED_MIN_W } from "../../../core/planner/geometry.ts";
import { useReducedMotion } from "motion/react-sync";
import { LabelResizer } from "../../LabelResizer.tsx";
import { NowLine } from "../PlannerAxis/NowLine.tsx";
import { PlannerAxis, rangeText } from "../PlannerAxis/PlannerAxis.tsx";
import { ViewState } from "../ViewState/ViewState.tsx";
import { unitsOf } from "../../../core/planner/people/units.ts";
import { capacityUi } from "../../planner/capacityUiStore.ts";
import { orderedDays, repeatReadout, type SharedModel } from "./model.ts";
import { NO_WHEEL, repeatHeld, wheelEvent, type RepeatKey, type WheelState } from "./barGesture.ts";
import s from "./SharedCapacity.module.css";
import { PersonSection, personViewOf } from "./PersonSection.tsx";
import {
  H_CAP,
  PX_PER_WEEK,
  DAY_W,
  type BarAddress,
  type BarEdits,
  type RepeatAim,
  dayInLane,
  barKey,
  type WriteState,
  type DaysOffRange,
  TimeUnit,
  infoOf,
  type BandSel,
  type SectionHandlers,
  type BandDrag,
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
