// Snoozing team rule alerts (054): pure and clock-free, tested with fixed clocks (FR-009).
// Ends are computed in the machine's local time; working days are the team's lower case names
// (as the sidebar holds them).

export interface Snooze {
  project: string;
  kind: "wi" | "pr";
  id: number;
  rule: string;
  subject?: string;
  /** Epoch ms. */
  end: number;
}

export type Duration = "1h" | "4h" | "tomorrow" | "nextWeek" | { hours: number };

export interface Split<T> {
  active: T[];
  snoozed: { item: T; end: number }[];
}

const HOUR_MS = 3_600_000;
const MAX_HOURS = 30 * 24;
const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday"];

/** `project|kind|id|rule|subject` (FR-002): never the message. */
export const snoozeKey = (s: Omit<Snooze, "end">): string =>
  `${s.project}|${s.kind}|${s.id}|${s.rule}|${s.subject ?? ""}`;

/** The snoozes whose end has not come. Returns the same list when none ended. */
export function prune(snoozes: readonly Snooze[], now: number): readonly Snooze[] {
  const live = snoozes.filter((s) => s.end > now);
  return live.length === snoozes.length ? snoozes : live;
}

/** Items snoozed now (with the end) and the rest, in their order. `keyOf` gives an item's `snoozeKey`. */
export function splitSnoozed<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
  snoozes: readonly Snooze[],
  now: number,
): Split<T> {
  const ends = new Map<string, number>();
  for (const s of snoozes) {
    if (s.end <= now) continue;
    const k = snoozeKey(s);
    ends.set(k, Math.max(ends.get(k) ?? 0, s.end));
  }
  const out: Split<T> = { active: [], snoozed: [] };
  for (const item of items) {
    const end = ends.get(keyOf(item));
    if (end === undefined) out.active.push(item);
    else out.snoozed.push({ item, end });
  }
  return out;
}

/** 00:00 local of the day `offset` days from `from`'s day (the Date constructor handles DST). */
const midnight = (from: Date, offset: number): Date =>
  new Date(from.getFullYear(), from.getMonth(), from.getDate() + offset);

/** When a snooze of this duration started at `now` ends (FR-003). */
export function endOf(duration: Duration, now: number, workingDays: readonly string[]): number {
  if (duration === "1h") return now + HOUR_MS;
  if (duration === "4h") return now + 4 * HOUR_MS;
  if (typeof duration === "object") return now + duration.hours * HOUR_MS;
  const names = new Set(
    (workingDays.length > 0 ? workingDays : WEEKDAYS).map((d) => d.toLowerCase()),
  );
  const works = (d: Date) => names.has(DAY_NAMES[d.getDay()] ?? "");
  const today = new Date(now);
  // Start the search the day after today, or on next ISO week's Monday.
  const first =
    duration === "tomorrow" ? 1 : (8 - today.getDay()) % 7 || 7; /* days to next Monday */
  for (let i = first; i < first + 7; i++) {
    const day = midnight(today, i);
    if (works(day)) return day.getTime();
  }
  return midnight(today, first).getTime();
}

const CUSTOM = /^(\d+)\s*([hd])$/i;

/** "3h", "2 d": 1 hour to 30 days; undefined for anything else. */
export function parseCustom(text: string): { hours: number } | undefined {
  const m = CUSTOM.exec(text.trim());
  if (!m) return undefined;
  const hours = Number(m[1]) * (m[2]?.toLowerCase() === "d" ? 24 : 1);
  return hours >= 1 && hours <= MAX_HOURS ? { hours } : undefined;
}

/** The input box's check: a message, or undefined when valid. */
export const validateCustom = (text: string): string | undefined =>
  parseCustom(text) ? undefined : "Use a number of hours or days, like 3h or 2d (1h to 30d).";

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/** "until 15:30" when it ends today, "until Thu 18 Dec" otherwise. */
export function untilText(end: number, now: number, locale?: string): string {
  const e = new Date(end);
  if (sameDay(e, new Date(now))) {
    return `until ${e.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}`;
  }
  return `until ${e.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" })}`;
}
