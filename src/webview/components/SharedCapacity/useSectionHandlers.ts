import { useCallback, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { dayToIso, type Day } from "../../../core/planner/dates.ts";
import { workingDayList } from "../../../core/planner/people/memberEdits.ts";
import { rangeText } from "../../../core/board/dateText.ts";
import { capacityUi } from "../../planner/capacityUiStore.ts";
import { BOARD_ZOOM } from "../../../core/board/timeScale.ts";
import { orderedDays } from "./model.ts";
import type { BandDrag, BandSel, BarAddress, RepeatAim, SectionHandlers } from "./shared.ts";
import type { SharedCapacityProps } from "./SharedCapacity.tsx";

const DEFAULT_PX = BOARD_ZOOM.capacityPlanner.default;

/** What the board keeps of its people: the hover, the days-off band, the calendar and the exact-hours card, and the one object of handlers the sections call. */
export function useSectionHandlers(
  {
    model,
    openMembers,
    initialHover,
    initialBand,
    initialCalendar,
    initialExact,
    onChangeDaysOff,
    onCopyDaysOff,
    onRemoveDaysOff,
    onToggleDaysOff,
    onLeave,
    onJoin,
    onRetryWrite,
    onOpenMembers,
    pxPerDay,
  }: Pick<
    SharedCapacityProps,
    | "model"
    | "openMembers"
    | "initialHover"
    | "initialBand"
    | "initialCalendar"
    | "initialExact"
    | "onChangeDaysOff"
    | "onCopyDaysOff"
    | "onRemoveDaysOff"
    | "onToggleDaysOff"
    | "onLeave"
    | "onJoin"
    | "onRetryWrite"
    | "onOpenMembers"
    | "pxPerDay"
  >,
  scroller: HTMLElement | null,
  setAim: Dispatch<SetStateAction<RepeatAim | undefined>>,
) {
  const [hover, setHover] = useState<{ personId: string; day: Day } | undefined>(initialHover);
  const [band, setBand] = useState<BandSel | undefined>(initialBand);
  const [bandDrag, setBandDrag] = useState<BandDrag | undefined>();
  const [calendar, setCalendar] = useState<string | undefined>(initialCalendar?.personId);
  // The exact-hours card (FR-008) and the repeat (FR-009): what the pointer is over and whether the key is down.
  const [exact, setExact] = useState<BarAddress | undefined>(initialExact);
  // The latest of what the handlers read: they are made once, so the sections keep the props they were given.
  const ui = useRef({ model, hover, band, bandDrag, scroller, openMembers, pxPerDay });
  ui.current = { model, hover, band, bandDrag, scroller, openMembers, pxPerDay };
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
          (clientX - el.getBoundingClientRect().left) / (ui.current.pxPerDay ?? DEFAULT_PX),
      ),
    [],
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
  return { hover, band, bandDrag, calendar, exact, handlers, dayAt };
}
