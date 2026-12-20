import { useState } from "react";
import { dayToIso, type Day } from "../../../core/planner/dates.ts";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import type { CalendarMonth } from "../SharedCapacity/model.ts";
import s from "./DaysOffCalendar.module.css";

export interface DaysOffCalendarProps {
  /** The person's name: the title and the accessible names. */
  person: string;
  /** "Dec 10 – Feb 15, all teams". */
  span: string;
  months: readonly CalendarMonth[];
  /** The days toggled at first (stories). */
  initialToggled?: readonly Day[];
  /** Save: the ISO dates of the toggled days (each flips: day off to working day, working day to day off). */
  onSave?: (days: string[]) => void;
  /** Cancel or Esc: the toggles are dropped. */
  onCancel?: () => void;
}

/** How many months show at a time. */
const VISIBLE = 2;

/**
 * Every days-off range of a person on a calendar of the release (045 T024): click a day to make it a day off or a
 * working day; the toggles are held here until Save (Cancel and Esc drop them). Days off are filled and hatched, a dot
 * on a problem, accent where toggled or not applied, dashed where taken off.
 * Built here: no library calendar fits (they are Tailwind components, none shows a person's days off with a status each).
 */
export function DaysOffCalendar({
  person,
  span,
  months,
  initialToggled,
  onSave,
  onCancel,
}: DaysOffCalendarProps) {
  const [toggled, setToggled] = useState<ReadonlySet<Day>>(() => new Set(initialToggled));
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
  const flip = (day: Day): void =>
    setToggled((cur) => {
      const next = new Set(cur);
      if (!next.delete(day)) next.add(day);
      return next;
    });
  const count = toggled.size;

  return (
    <div
      className={s.root}
      role="dialog"
      aria-label={`${person}: days off`}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onCancel?.();
        }
      }}
    >
      <div className={s.head}>
        <div className={s.title}>
          {person} · days off <span className={s.sub}>{span}</span>
        </div>
        <Button
          variant="icon"
          compact
          icon="chevron-left"
          label="Previous month"
          disabled={start === 0}
          onClick={() => setFirst(start - 1)}
        />
        <Button
          variant="icon"
          compact
          icon="chevron-right"
          label="Next month"
          disabled={start + VISIBLE >= months.length}
          onClick={() => setFirst(start + 1)}
        />
      </div>
      <div className={s.cal}>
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
              const flipped = toggled.has(c.day);
              const wasOff = c.status === "off" || c.status === "edited";
              const off = wasOff !== flipped;
              return (
                <span
                  key={c.day}
                  role="button"
                  tabIndex={c.outside ? -1 : 0}
                  data-day={c.day}
                  data-out={c.outside || undefined}
                  aria-label={`${m.title.split(" ")[0] ?? ""} ${String(c.date)}${off ? ", day off" : ""}${flipped ? (off ? ", will be a day off" : ", will be a working day") : c.status === "edited" ? ", not saved" : c.status === "removed" ? ", removed, not saved" : ""}`}
                  aria-disabled={c.outside || undefined}
                  aria-pressed={c.outside ? undefined : off}
                  className={cx(
                    s.d,
                    c.weekend && s.we,
                    c.outside && s.out,
                    c.today && s.today,
                    !flipped && c.status === "off" && s.of,
                    !flipped && c.status === "edited" && s.ed,
                    !flipped && c.status === "removed" && s.rm,
                    flipped && off && s.pendOff,
                    flipped && !off && s.pendOn,
                    c.warning && s.wn,
                  )}
                  onClick={() => !c.outside && flip(c.day)}
                  onKeyDown={(e) => {
                    if (c.outside || (e.key !== "Enter" && e.key !== " ")) return;
                    e.preventDefault();
                    flip(c.day);
                  }}
                >
                  {c.date}
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <div className={s.actions}>
        <span className={s.sub}>
          Click a day to make it a day off or a working day.
          {count > 0 && (
            <b className={s.strong}>
              {" "}
              {count === 1 ? "1 day changed" : `${String(count)} days changed`}
            </b>
          )}
        </span>
        <span className={s.fill} />
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          variant="primary"
          disabled={count === 0}
          onClick={() => onSave?.([...toggled].sort((a, b) => a - b).map(dayToIso))}
        >
          Save
        </Button>
      </div>
    </div>
  );
}
