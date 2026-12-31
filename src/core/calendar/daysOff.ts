import ICAL from "ical.js";
import { CalendarError } from "./link";

const DAYS_AHEAD = 400;
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const UNTIL_SHIFT_MS = 13 * HOUR_MS;
/** Occurrences of one series between two looks at the clock. */
const BATCH = 500;

export interface CalendarDaysOffOptions {
  /** YYYY-MM-DD: the first day that counts. */
  today: string;
  /** How long an event with times must cover a day to count. */
  dailyTargetHours: number;
  /** Epoch ms after which the reading is given up. */
  deadline: number;
}

interface Window {
  first: string;
  last: string;
  targetMs: number;
  days: Set<string>;
}

/**
 * The possible days off in a calendar's text, sorted (061/FR-006).
 * Nothing but dates leaves this function.
 */
export async function calendarDaysOff(
  text: string,
  { today, dailyTargetHours, deadline }: CalendarDaysOffOptions,
): Promise<string[]> {
  const calendar = parse(text);
  const window: Window = {
    first: today,
    last: addDays(today, DAYS_AHEAD),
    targetMs: dailyTargetHours * HOUR_MS,
    days: new Set(),
  };
  const checkDeadline = () => {
    if (Date.now() > deadline) throw new CalendarError("tooLarge");
  };

  // Moved occurrences are events of their own; their series must leave out the date they replace.
  const singles: ICAL.Component[] = [];
  const series: ICAL.Component[] = [];
  const replaced = new Map<string, Set<string>>();
  for (const event of calendar.getAllSubcomponents("vevent")) {
    const recurrenceId = event.getFirstPropertyValue("recurrence-id") as ICAL.Time | null;
    if (recurrenceId) {
      const uid = String(event.getFirstPropertyValue("uid"));
      const keys = replaced.get(uid) ?? new Set<string>();
      replaced.set(uid, keys.add(occurrenceKey(recurrenceId)));
      singles.push(event);
    } else if (event.hasProperty("rrule") || event.hasProperty("rdate")) {
      series.push(event);
    } else {
      singles.push(event);
    }
  }

  checkDeadline();
  for (const event of singles) {
    skippingBroken(() => {
      if (!canBeDayOff(event)) return;
      const start = startOf(event);
      addOccurrence(window, start, lengthOf(event, start));
    });
  }

  // Only these are expanded: a long daily series of meetings costs seconds and gives nothing.
  for (const event of series) {
    await yieldToHost();
    checkDeadline();
    try {
      if (!canBeDayOff(event)) continue;
      const start = startOf(event);
      const length = lengthOf(event, start);
      const skip = replaced.get(String(event.getFirstPropertyValue("uid")));
      if (start.isDate) untilAsDate(event);
      const expansion = new ICAL.RecurExpansion({ component: event, dtstart: start });
      // Two days of margin: the event's time zone may be a day away from the computer's.
      const stop = addDays(window.last, 2);
      let count = 0;
      for (let next = expansion.next(); next && dateOf(next) <= stop; next = expansion.next()) {
        if (!skip?.has(occurrenceKey(next))) addOccurrence(window, next, length);
        if (++count % BATCH === 0) {
          await yieldToHost();
          checkDeadline();
        }
      }
    } catch (error) {
      // A rule that cannot be expanded loses its own series only.
      if (error instanceof CalendarError) throw error;
    }
  }

  checkDeadline();
  return [...window.days].sort();
}

function parse(text: string): ICAL.Component {
  try {
    const calendar = new ICAL.Component(ICAL.parse(text) as unknown[]);
    if (calendar.name === "vcalendar") return calendar;
  } catch {
    // The parser's message quotes the text, so it goes no further.
  }
  throw new CalendarError("notACalendar");
}

function skippingBroken(read: () => void): void {
  try {
    read();
  } catch {
    // One unreadable event does not hide the others.
  }
}

function yieldToHost(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

/** By the event's own marks: busy when all-day, out of office when it has times. */
function canBeDayOff(event: ICAL.Component): boolean {
  const status = mark(event, "status");
  if (status === "CANCELLED" || status === "TENTATIVE") return false;
  const busy = mark(event, "x-microsoft-cdo-busystatus");
  if (busy === "OOF") return true;
  if (busy === "FREE" || busy === "TENTATIVE" || busy === "WORKINGELSEWHERE") return false;
  const start = event.getFirstPropertyValue("dtstart") as ICAL.Time | null;
  return start?.isDate === true && mark(event, "transp") !== "TRANSPARENT";
}

function mark(event: ICAL.Component, name: string): string {
  return String(event.getFirstPropertyValue(name) ?? "").toUpperCase();
}

function startOf(event: ICAL.Component): ICAL.Time {
  return event.getFirstPropertyValue("dtstart") as ICAL.Time;
}

/** Days for an all-day event (its end is the day after the last one), milliseconds otherwise. */
function lengthOf(event: ICAL.Component, start: ICAL.Time): number {
  const end = new ICAL.Event(event).endDate;
  if (start.isDate) {
    return Math.max(1, Math.round((Date.parse(dateOf(end)) - Date.parse(dateOf(start))) / DAY_MS));
  }
  return end.toJSDate().getTime() - start.toJSDate().getTime();
}

/**
 * Outlook ends an all-day series with the last day's local midnight as a time, so the
 * expansion, comparing it with dates, loses the last day. The date it names is kept instead:
 * 13 hours later in UTC is that date for every zone from UTC−10 to UTC+13.
 */
function untilAsDate(event: ICAL.Component): void {
  for (const property of event.getAllProperties("rrule")) {
    const rule = property.getFirstValue() as ICAL.Recur;
    if (!rule.until || rule.until.isDate) continue;
    const shifted = new Date(rule.until.toJSDate().getTime() + UNTIL_SHIFT_MS);
    rule.until = ICAL.Time.fromDateString(shifted.toISOString().slice(0, 10));
  }
}

function addOccurrence(window: Window, start: ICAL.Time, length: number): void {
  if (start.isDate) {
    const first = dateOf(start);
    const end = addDays(first, length);
    for (
      let day = first < window.first ? window.first : first;
      day < end && day <= window.last;
      day = addDays(day, 1)
    ) {
      window.days.add(day);
    }
    return;
  }

  const from = start.toJSDate().getTime();
  const to = from + length;
  const day = new Date(from);
  day.setHours(0, 0, 0, 0);
  while (day.getTime() < to) {
    const date = localDate(day);
    if (date > window.last) return;
    const midnight = day.getTime();
    day.setDate(day.getDate() + 1);
    const covered = Math.min(to, day.getTime()) - Math.max(from, midnight);
    if (date >= window.first && covered > 0 && covered >= window.targetMs) window.days.add(date);
  }
}

/** The same for a series occurrence and for the recurrence id that replaces it. */
function occurrenceKey(time: ICAL.Time): string {
  return time.isDate ? dateOf(time) : String(time.toJSDate().getTime());
}

function dateOf(time: ICAL.Time): string {
  return format(time.year, time.month, time.day);
}

function localDate(date: Date): string {
  return format(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

function format(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}
