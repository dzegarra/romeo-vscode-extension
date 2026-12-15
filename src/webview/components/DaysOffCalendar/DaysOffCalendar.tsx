import { useRef, useState, type PointerEvent } from "react";
import { dayToIso, type Day } from "../../../core/planner/dates.ts";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { orderedDays, type CalendarMonth, type OffBand } from "../SharedCapacity/model.ts";
import s from "./DaysOffCalendar.module.css";

export interface DaysOffCalendarProps {
  /** The person's name: the title and the accessible names. */
  person: string;
  /** "Dec 10 – Feb 15, all teams". */
  span: string;
  months: readonly CalendarMonth[];
  /** The person's bands: the footer reads the selected one. */
  bands: readonly OffBand[];
  /** "5 days" for a band (working days). */
  daysText?: (band: OffBand) => string;
  /** The band selected at first (stories): its position in the list. */
  initialSelected?: number;
  /** A drag across days shown at first (stories). */
  initialDrag?: { from: Day; to: Day };
  /** Drag across days: one more range. */
  onAdd?: (range: { start: string; end: string }) => void;
  /** Drag an end of a range: the range at `index` replaced. */
  onChange?: (index: number, range: { start: string; end: string }) => void;
  onRemove?: (index: number) => void;
  onDone?: () => void;
}

/** How many months show at a time. */
const VISIBLE = 2;

type Drag =
  | { kind: "add"; anchor: Day; day: Day }
  | { kind: "edge"; index: number; fixed: Day; day: Day };

/**
 * Every days-off range of a person on a calendar of the release (045 T024, option B of the approved board "Members
 * capacity · days off"): drag across days to add, drag the first or last day of a range to change it, click a range to
 * select it (then Remove). Days off hatched, a dot on a problem, accent where not applied, dashed where removed.
 * Built here: no library calendar fits (they are Tailwind components, none draws bands of days or drags across them).
 */
export function DaysOffCalendar({
  person,
  span,
  months,
  bands,
  daysText,
  initialSelected,
  initialDrag,
  onAdd,
  onChange,
  onRemove,
  onDone,
}: DaysOffCalendarProps) {
  const [selected, setSelected] = useState<number | undefined>(initialSelected);
  const [drag, setDrag] = useState<Drag | undefined>(
    initialDrag && { kind: "add", anchor: initialDrag.from, day: initialDrag.to },
  );
  // Two months show at a time, starting on the one that holds today (else the first).
  const [first, setFirst] = useState(() =>
    Math.max(
      0,
      Math.min(
        months.findIndex((m) => m.days.some((c) => c.today)),
        months.length - VISIBLE,
      ),
    ),
  );
  const start = Math.max(0, Math.min(first, months.length - VISIBLE));
  const shown = months.slice(start, start + VISIBLE);
  const moved = useRef(false);
  const band = selected === undefined ? undefined : bands.find((b) => b.index === selected);

  const dayOf = (e: PointerEvent): Day | undefined => {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-day]");
    return el && el.dataset.out !== "true" ? Number(el.dataset.day) : undefined;
  };
  const press = (e: PointerEvent, day: Day, index?: number): void => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    moved.current = false;
    const own = index === undefined ? undefined : bands.find((b) => b.index === index);
    // An end of the selected range: dragging it changes the range.
    if (own && index === selected && (day === own.start || day === own.end - 1)) {
      const fixed = day === own.start ? own.end - 1 : own.start;
      setDrag({ kind: "edge", index: index as number, fixed, day });
    } else setDrag({ kind: "add", anchor: day, day });
  };
  const move = (e: PointerEvent): void => {
    const day = dayOf(e);
    if (!drag || day === undefined || day === drag.day) return;
    moved.current = true;
    setDrag({ ...drag, day });
  };
  const release = (index?: number): void => {
    if (!drag) return;
    const d = drag;
    setDrag(undefined);
    if (d.kind === "edge") {
      // A click on an end of the selected range (no drag) unselects it, like a click on its other days.
      if (!moved.current) {
        setSelected(undefined);
        return;
      }
      const { first, last } = orderedDays(d.fixed, d.day);
      onChange?.(d.index, { start: dayToIso(first), end: dayToIso(last) });
      setSelected(undefined);
    } else if (d.anchor === d.day && !moved.current && index !== undefined) {
      setSelected(index === selected ? undefined : index);
    } else {
      const { first, last } = orderedDays(d.anchor, d.day);
      onAdd?.({ start: dayToIso(first), end: dayToIso(last) });
      setSelected(undefined);
    }
  };
  const live = drag
    ? orderedDays(drag.kind === "add" ? drag.anchor : drag.fixed, drag.day)
    : undefined;

  return (
    <div
      className={s.root}
      role="dialog"
      aria-label={`${person}: days off`}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onDone?.();
        }
      }}
    >
      <div className={s.head}>
        <div className={s.title}>
          {person} · days off <span className={s.sub}>{span}</span>
        </div>
        <Button
          variant="icon"
          icon="chevron-left"
          label="Previous month"
          disabled={start === 0}
          onClick={() => setFirst(start - 1)}
        />
        <Button
          variant="icon"
          icon="chevron-right"
          label="Next month"
          disabled={start + VISIBLE >= months.length}
          onClick={() => setFirst(start + 1)}
        />
      </div>
      <div className={s.cal} onPointerCancel={() => setDrag(undefined)}>
        {shown.map((m) => (
          <div key={m.key} className={s.month}>
            <span className={s.mt}>{m.title}</span>
            {["M", "T", "W", "T", "F", "S", "S"].map((w, i) => (
              <span key={i} className={s.wd} aria-hidden>
                {w}
              </span>
            ))}
            {Array.from({ length: m.lead }, (_, i) => (
              <span key={`lead${String(i)}`} />
            ))}
            {m.days.map((c) => {
              const isLive = live && c.day >= live.first && c.day <= live.last;
              return (
                <span
                  key={c.day}
                  role="button"
                  tabIndex={-1}
                  data-day={c.day}
                  data-out={c.outside || undefined}
                  aria-label={`${m.title.split(" ")[0] ?? ""} ${String(c.date)}${c.status ? `, days off${c.status === "edited" ? ", not saved" : c.status === "removed" ? ", removed, not saved" : ""}` : ""}`}
                  aria-disabled={c.outside || undefined}
                  className={cx(
                    s.d,
                    c.weekend && s.we,
                    c.outside && s.out,
                    c.today && s.today,
                    c.status === "off" && s.of,
                    c.status === "edited" && s.ed,
                    c.status === "removed" && s.rm,
                    c.warning && s.wn,
                    (isLive || (c.index !== undefined && c.index === selected)) && s.sel,
                  )}
                  onPointerDown={(e) => !c.outside && press(e, c.day, c.index)}
                  onPointerMove={move}
                  onPointerUp={() => release(c.index)}
                >
                  {c.date}
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <div className={s.actions}>
        {band ? (
          <span>
            <b className={s.strong}>{band.range}</b>
            {daysText ? ` · ${daysText(band)}` : ""}
            {band.problem && <span className={s.warn}> · ⚠ {band.problem}</span>}
          </span>
        ) : (
          <span className={s.sub}>
            Drag across days to add; drag a range's first or last day to change it; click a range to
            select it. Saved on Save changes.
          </span>
        )}
        <span className={s.fill} />
        {band && selected !== undefined && (
          <Button
            variant="ghost"
            icon="trash"
            onClick={() => {
              onRemove?.(selected);
              setSelected(undefined);
            }}
          >
            Remove
          </Button>
        )}
        <Button variant="secondary" onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  );
}
