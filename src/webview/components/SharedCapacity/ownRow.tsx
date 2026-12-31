// What only the signed-in user's own row has (061): the calendar's button, list and marks.
import { useCallback, useRef, useState, type ReactNode } from "react";
import type { Day } from "../../../core/planner/dates.ts";
import { CalendarDaysOff } from "../CalendarDaysOff/CalendarDaysOff.tsx";
import { CalendarMarks } from "../CalendarDaysOff/CalendarMarks.tsx";
import type { CalendarDaysOffData, CalendarSprint } from "../CalendarDaysOff/types.ts";
import type { PersonRow } from "./model.ts";
import s from "./SharedCapacity.module.css";
import type { SharedCapacityProps } from "./SharedCapacity.tsx";

/** What the board hands to the user's own section. */
export interface OwnRowProps {
  myCalendar?: CalendarDaysOffData | undefined;
  listOpen?: boolean;
  setListOpen?: (open: boolean) => void;
  /** No calendar connected: the link in the days-off calendar (061/FR-001). */
  onCompareCalendar?: (() => void) | undefined;
}

/** The props of the user's own section; the list's open state is the host's, else the view's own. */
export function useOwnRow({
  calendar,
  calendarListOpen,
  onCalendarListOpen,
  onCompareCalendar,
}: Pick<
  SharedCapacityProps,
  "calendar" | "calendarListOpen" | "onCalendarListOpen" | "onCompareCalendar"
>): OwnRowProps {
  const [own, setOwn] = useState(false);
  const told = useRef(onCalendarListOpen);
  told.current = onCalendarListOpen;
  // Stays the same, so the section is not drawn again for it.
  const setListOpen = useCallback((next: boolean) => {
    setOwn(next);
    told.current?.(next);
  }, []);
  return {
    myCalendar: calendar,
    listOpen: calendarListOpen ?? own,
    setListOpen,
    onCompareCalendar: calendar ? undefined : onCompareCalendar,
  };
}

/** The team sprints of a person's lanes, for the calendar's confirmation. */
const calendarSprints = (person: PersonRow): CalendarSprint[] =>
  person.lanes.flatMap((lane) =>
    lane.bars.map(({ sprintId, name, start, end }) => ({
      teamId: lane.teamId,
      team: lane.team,
      sprintId,
      name,
      start,
      end,
    })),
  );

/**
 * The calendar's button (it stays while the plan is locked: its Add… is what is disabled), that button with
 * Days off… after it, and the marks over the day bars. Without a calendar: Days off… alone, as it was.
 */
export function ownRow(
  { myCalendar, listOpen = false, setListOpen }: OwnRowProps,
  person: PersonRow,
  daysOff: ReactNode,
  { x, locked }: { x: (day: Day) => number; locked: boolean },
): { button: ReactNode; buttons: ReactNode; marks: ReactNode } {
  if (!myCalendar || !setListOpen) return { button: null, buttons: daysOff, marks: null };
  const button = (
    <CalendarDaysOff
      data={myCalendar}
      sprints={calendarSprints(person)}
      open={listOpen}
      onOpenChange={setListOpen}
      locked={locked}
    />
  );
  return {
    button,
    buttons: (
      <span className={s.rowButtons}>
        {button}
        {daysOff}
      </span>
    ),
    marks: <CalendarMarks data={myCalendar} x={x} onOpen={() => setListOpen(true)} />,
  };
}
