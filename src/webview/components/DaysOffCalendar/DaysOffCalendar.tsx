import { useMemo, useState, type ComponentProps } from "react";
import type { Matcher } from "react-day-picker";
import { dayToIso, type Day } from "../../../core/planner/dates.ts";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import type { CalendarMonth } from "../SharedCapacity/model.ts";
import { Calendar, CalendarDayButton } from "../ui/calendar/index.ts";
import { dateToDay, dayToDate } from "./dayDate.ts";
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
  /**
   * "Compare with my calendar…" in the title line (061/FR-001): given only for the user's own calendar while none is
   * connected.
   */
  onCompareCalendar?: () => void;
}

/** How many months show at a time. */
const VISIBLE = 2;

const WEEKDAY = ["S", "M", "T", "W", "T", "F", "S"];
const FORMATTERS = { formatWeekdayName: (d: Date) => WEEKDAY[d.getDay()] ?? "" };

/** The status classes of one day, read from its modifiers. */
function DayButton({
  day,
  modifiers,
  className,
  ...rest
}: ComponentProps<typeof CalendarDayButton>) {
  const out = Boolean(modifiers.disabled);
  return (
    <CalendarDayButton
      size="sm"
      day={day}
      // react-day-picker's own selected and today looks stay off: the statuses are ours.
      modifiers={{ ...modifiers, selected: false, today: false }}
      className={cx(
        className,
        modifiers.weekend && s.weekend,
        modifiers.boardToday && s.today,
        modifiers.dayOff && s.dayOff,
        modifiers.edited && s.edited,
        modifiers.removed && s.removed,
        modifiers.toOff && s.edited,
        modifiers.toWork && s.toWork,
        modifiers.warning && s.warning,
      )}
      data-day={dateToDay(day.date)}
      data-out={out || undefined}
      aria-pressed={out ? undefined : Boolean(modifiers.isOff)}
      {...rest}
    />
  );
}
const PARTS = { DayButton };

/**
 * Every days-off range of a person on a calendar of the release (045 T024), on baby-ui's `calendar` in
 * `mode="multiple"`: click a day (Enter, Space) to make it a day off or a working day; the toggles are held here
 * until Save (Cancel and Esc drop them). Each status is a modifier: off (hatched), edited, removed, toggled to off,
 * toggled to working, a dot on a problem, weekend, today; days outside the board are disabled.
 */
export function DaysOffCalendar({
  person,
  span,
  months,
  initialToggled,
  onSave,
  onCancel,
  onCompareCalendar,
}: DaysOffCalendarProps) {
  const [toggled, setToggled] = useState<ReadonlySet<Day>>(() => new Set(initialToggled));
  const flip = (day: Day): void =>
    setToggled((cur) => {
      const next = new Set(cur);
      if (!next.delete(day)) next.add(day);
      return next;
    });
  const count = toggled.size;

  const visible = Math.min(VISIBLE, months.length);
  // Two months show at a time, starting on the one that holds today (else the first).
  const todayIndex = months.findIndex((m) => m.days.some((c) => c.today));
  const first = Math.max(0, Math.min(todayIndex, months.length - visible));
  const firstDay = months[0]?.days[0]?.day;
  const lastMonth = months[months.length - 1]?.days[0]?.day;

  // The board's days by number, and the modifiers drawn from them and the held toggles.
  const view = useMemo(() => {
    const info = new Map<
      Day,
      {
        label: string;
        weekend: boolean;
        outside: boolean;
        today: boolean;
        status?: string;
        warning: boolean;
      }
    >();
    for (const m of months)
      for (const c of m.days)
        info.set(c.day, {
          label: `${m.title.split(" ")[0] ?? ""} ${String(c.date)}`,
          weekend: c.weekend,
          outside: c.outside,
          today: c.today,
          ...(c.status ? { status: c.status } : {}),
          warning: Boolean(c.warning),
        });
    const at = (date: Date) => info.get(dateToDay(date));
    const isOff = (date: Date): boolean => {
      const c = at(date);
      if (!c) return false;
      const wasOff = c.status === "off" || c.status === "edited";
      return wasOff !== toggled.has(dateToDay(date));
    };
    const has = (test: (date: Date) => boolean): Matcher => test;
    const modifiers = {
      weekend: has((d) => at(d)?.weekend === true),
      boardToday: has((d) => at(d)?.today === true),
      warning: has((d) => at(d)?.warning === true),
      isOff: has(isOff),
      dayOff: has((d) => at(d)?.status === "off" && !toggled.has(dateToDay(d))),
      edited: has((d) => at(d)?.status === "edited" && !toggled.has(dateToDay(d))),
      removed: has((d) => at(d)?.status === "removed" && !toggled.has(dateToDay(d))),
      toOff: has((d) => toggled.has(dateToDay(d)) && isOff(d)),
      toWork: has((d) => toggled.has(dateToDay(d)) && !isOff(d)),
    };
    const label = (date: Date): string => {
      const c = at(date);
      if (!c) return "";
      const flipped = toggled.has(dateToDay(date));
      const off = isOff(date);
      return `${c.label}${off ? ", day off" : ""}${flipped ? (off ? ", will be a day off" : ", will be a working day") : c.status === "edited" ? ", not saved" : c.status === "removed" ? ", removed, not saved" : ""}`;
    };
    return {
      modifiers,
      label,
      disabled: has((d) => {
        const c = at(d);
        return !c || c.outside;
      }),
    };
  }, [months, toggled]);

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
        {onCompareCalendar && (
          <span className={s.compare}>
            <Button variant="link" compact onClick={onCompareCalendar}>
              Compare with my calendar…
            </Button>
          </span>
        )}
      </div>
      {firstDay !== undefined && lastMonth !== undefined && (
        <Calendar
          mode="multiple"
          size="sm"
          className={s.cal}
          classNames={{ months: "relative flex flex-row gap-4" }}
          numberOfMonths={visible}
          weekStartsOn={1}
          showOutsideDays={false}
          defaultMonth={dayToDate(months[first]?.days[0]?.day ?? firstDay)}
          startMonth={dayToDate(firstDay)}
          endMonth={dayToDate(lastMonth)}
          selected={[...toggled].map(dayToDate)}
          onSelect={(_, trigger) => flip(dateToDay(trigger))}
          disabled={view.disabled}
          modifiers={view.modifiers}
          formatters={FORMATTERS}
          labels={{ labelDayButton: (date) => view.label(date) }}
          components={PARTS}
        />
      )}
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
