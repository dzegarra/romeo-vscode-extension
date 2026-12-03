import { addWorkingMs, workingMsBetween } from "./waiting";

// The review clock (020 FR-005, FR-006): how long a review has waited in working time against the
// user's `overdueAfterDays` (ported from the old project's reviewRequests and reviewDue). Pure, local
// time zone; the time zone parameter is for the texts in tests.

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** The default of `romeo-azdo.reviews.dueSoonHours` (OLD's default): working hours left that read as due soon. */
export const DUE_SOON_HOURS = 6;
/** Up to this many days away, a day is told by its weekday instead of its date. */
const WEEKDAY_RANGE_DAYS = 6;

export type ReviewUrgency = "fresh" | "dueSoon" | "overdue";

export interface ReviewRules {
  /** Working days a review may wait; 0: no clock. */
  overdueAfterDays: number;
  /** The team's working days ("monday".."sunday"); none known: Mon-Fri. */
  workingDays: readonly string[];
  /** Working hours left or fewer read as due soon (021 FR-009); absent: `DUE_SOON_HOURS`. */
  dueSoonHours?: number;
}

/** Reviews to show: all, or the required ones; the optional ones left out are counted. */
export function splitOptional<T extends { required: boolean }>(
  requests: readonly T[],
  includeOptional: boolean,
): { shown: T[]; hiddenOptional: number } {
  if (includeOptional) return { shown: [...requests], hiddenOptional: 0 };
  const shown = requests.filter((r) => r.required);
  return { shown, hiddenOptional: requests.length - shown.length };
}

const toMs = (at: string | number): number => (typeof at === "number" ? at : Date.parse(at));

/** Working time since publication. */
export function waitingMs(
  publishedAt: string | number,
  now: number,
  workingDays: readonly string[],
): number {
  return workingMsBetween(toMs(publishedAt), now, workingDays);
}

/** When the review is due: publication plus the review time in working time. */
export function dueAt(publishedAt: string | number, rules: ReviewRules): number {
  return addWorkingMs(toMs(publishedAt), rules.overdueAfterDays * DAY_MS, rules.workingDays);
}

/** Working time left; negative or 0 once overdue. */
export function timeLeftMs(publishedAt: string | number, now: number, rules: ReviewRules): number {
  return rules.overdueAfterDays * DAY_MS - waitingMs(publishedAt, now, rules.workingDays);
}

/** Overdue from the due moment; due soon when `dueSoonHours` working hours or fewer are left (021 FR-009). */
export function reviewUrgency(
  publishedAt: string | number,
  now: number,
  rules: ReviewRules,
): ReviewUrgency {
  const left = timeLeftMs(publishedAt, now, rules);
  if (left <= 0) return "overdue";
  return left <= (rules.dueSoonHours ?? DUE_SOON_HOURS) * HOUR_MS ? "dueSoon" : "fresh";
}

/** The late ones among the required reviews (optional ones are never late). */
export function countLate(reviews: readonly { required: boolean; urgency?: ReviewUrgency }[]): {
  overdue: number;
  dueSoon: number;
} {
  const count = (u: ReviewUrgency) => reviews.filter((r) => r.required && r.urgency === u).length;
  return { overdue: count("overdue"), dueSoon: count("dueSoon") };
}

interface LocalParts {
  day: number;
  weekday: string;
  month: string;
  dayOfMonth: string;
  time: string;
}

function localParts(ms: number, timeZone?: string): LocalParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  }).formatToParts(new Date(ms));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const monthIndex = new Date(`${part("month")} 1, 2000`).getMonth();
  return {
    day: Math.round(Date.UTC(Number(part("year")), monthIndex, Number(part("day"))) / DAY_MS),
    weekday: part("weekday"),
    month: part("month"),
    dayOfMonth: part("day"),
    time: `${part("hour")}:${part("minute")}`,
  };
}

/** "today 14:30", "tomorrow 09:10", "yesterday 10:00", "Mon 09:10", "Oct 12, 09:10". */
export function formatDueMoment(due: number, now: number, timeZone?: string): string {
  const target = localParts(due, timeZone);
  const days = target.day - localParts(now, timeZone).day;
  if (days === 0) return `today ${target.time}`;
  if (days === 1) return `tomorrow ${target.time}`;
  if (days === -1) return `yesterday ${target.time}`;
  if (Math.abs(days) <= WEEKDAY_RANGE_DAYS) return `${target.weekday} ${target.time}`;
  return `${target.month} ${target.dayOfMonth}, ${target.time}`;
}

/** "12 min", "5 h", "2 d 3 h" (OLD's formatWait). */
function formatWait(ms: number): string {
  const hours = Math.floor(ms / HOUR_MS);
  if (hours < 1) return `${Math.floor(ms / 60_000)} min`;
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  return hours % 24 ? `${days} d ${hours % 24} h` : `${days} d`;
}

export interface ReviewClockInput extends ReviewRules {
  publishedAt: string | number;
  required: boolean;
  /** The PR's CI status; no clock while it is queued or running. */
  ci?: string;
  /** Epoch ms. */
  now: number;
  timeZone?: string;
}

/**
 * The review card's clock row: the share of the review time used (capped at 100), its tone and its
 * text. None for an optional review, with 0 days, or while the PR's CI runs.
 */
export function reviewClock(
  input: ReviewClockInput,
): { pct: number; tone: "fresh" | "soon" | "overdue"; at: string; short: string } | undefined {
  if (!input.required || input.overdueAfterDays <= 0) return undefined;
  if (input.ci === "queued" || input.ci === "running") return undefined;
  const urgency = reviewUrgency(input.publishedAt, input.now, input);
  const total = input.overdueAfterDays * DAY_MS;
  const waited = waitingMs(input.publishedAt, input.now, input.workingDays);
  const left = timeLeftMs(input.publishedAt, input.now, input);
  const moment = formatDueMoment(dueAt(input.publishedAt, input), input.now, input.timeZone);
  return urgency === "overdue"
    ? {
        pct: 100,
        tone: "overdue",
        at: `overdue since ${moment}`,
        short: `overdue by ${formatWait(-left)}`,
      }
    : {
        pct: Math.max(0, Math.min(99, Math.floor((waited / total) * 100))),
        tone: urgency === "dueSoon" ? "soon" : "fresh",
        at: `due ${moment}`,
        short: `${formatWait(left)} left`,
      };
}
