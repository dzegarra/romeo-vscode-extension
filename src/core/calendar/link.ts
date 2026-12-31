/** Why a calendar could not be read (061/FR-003). */
export type CalendarFailure = "unreachable" | "refused" | "notACalendar" | "tooLarge";

/** Carries the case only: its message never holds the link. */
export class CalendarError extends Error {
  readonly failure: CalendarFailure;

  constructor(failure: CalendarFailure) {
    super(failure);
    this.name = "CalendarError";
    this.failure = failure;
  }
}

const MESSAGES: Record<CalendarFailure, string> = {
  unreachable: "The calendar is not reachable. Check the link and your connection.",
  refused: "The calendar was refused. The link may be wrong or turned off.",
  notACalendar:
    "This is not a calendar. Use the https or webcal link of a calendar in iCalendar (ICS) format.",
  tooLarge: "The calendar is too large to read (over 20 MB).",
};

export function calendarFailureMessage(failure: CalendarFailure): string {
  return MESSAGES[failure];
}

/**
 * The address to download for a pasted link (061/FR-003): `https`, or `webcal` read over `https`.
 * Anything else throws `notACalendar`, as nothing was asked that could be unreachable or refused.
 */
export function parseCalendarLink(text: string): string {
  const match = /^(?:https|webcal):\/\/(\S+)$/i.exec(text.trim());
  if (match) {
    try {
      return new URL(`https://${match[1]}`).href;
    } catch {
      // The URL error holds the link: it must not travel.
    }
  }
  throw new CalendarError("notACalendar");
}
