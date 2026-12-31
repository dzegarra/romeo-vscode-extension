import type { KeyboardEvent } from "react";
import { parseDay, type Day } from "../../../core/planner/dates.ts";
import { Glyph } from "../icons.tsx";
import { isoSpanText } from "./dates.ts";
import { toAdd, type CalendarDaysOffData } from "./types.ts";
import s from "./CalendarDaysOff.module.css";

/**
 * A dashed box with a calendar over each range to add, on the days of the person's header; it opens the list.
 * The bars under it stay: these are still working days.
 */
export function CalendarMarks({
  data,
  x,
  onOpen,
}: {
  data: CalendarDaysOffData;
  x: (day: Day) => number;
  onOpen: () => void;
}) {
  return toAdd(data).map((d) => {
    const left = x(parseDay(d.start) as Day);
    return (
      <span
        key={d.start}
        className={s.mark}
        style={{ left, width: x((parseDay(d.end) as Day) + 1) - left }}
        role="button"
        tabIndex={0}
        aria-label={`Possible day off ${isoSpanText(d.start, d.end)}`}
        onClick={onOpen}
        onKeyDown={(e: KeyboardEvent) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          // The row's own keys are not the mark's.
          e.stopPropagation();
          onOpen();
        }}
      >
        <i>
          <Glyph name="calendar" size={10} />
        </i>
      </span>
    );
  });
}
