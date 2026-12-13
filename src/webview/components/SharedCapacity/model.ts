// The Members capacity view's model (045/FR-001–FR-005, FR-020): what `planner/sharedBoard.ts` builds from the
// host's data and the screen draws. Positions are days (`Day`); an end is exclusive. Pure.
import type { Cadence } from "../../../core/planner/cadences.ts";
import type { Day } from "../../../core/planner/dates.ts";
import type { CapacityUnits } from "../../../core/planner/people/units.ts";

/** One activity's hours in a day or a team sprint; `key` "" is the unassigned activity. */
export interface Segment {
  key: string;
  hours: number;
}

/** An activity's hours in a day, summed over the person's teams, for the day card (FR-002). */
export interface CardActivity extends Segment {
  /** Typed on this screen, not applied. */
  edited: boolean;
}

/** A team's hours in a day, summed over activities. */
export interface CardTeam {
  team: string;
  hours: number;
  /** Typed on this screen, not applied. */
  edited: boolean;
  /** The team has the day off: no hours expected. */
  teamOff?: boolean;
}

/** What the day card lists: activities in process order (no activity last), teams in followed order. */
export interface DayCardData {
  activities: CardActivity[];
  teams: CardTeam[];
}

/** One working day in a person's header (FR-001): hours per activity and what makes them. */
export interface DayBar {
  day: Day;
  /** "Thu Jan 14". */
  label: string;
  segments: Segment[];
  total: number;
  card: DayCardData;
  /** The person has the day off in every team: the card says so and lists nothing. */
  off?: boolean;
}

/** A team sprint of a person as a bar in the team's lane (FR-003). */
export interface SprintBar {
  teamId: string;
  sprintId: string;
  name: string;
  start: Day;
  /** Exclusive. */
  end: Day;
  segments: Segment[];
  total: number;
  /** Typed on this screen, not applied. */
  edited: boolean;
  /** Ended before today: faded, locked. */
  past: boolean;
  /** No hours: "Add hours…". */
  empty: boolean;
  /** "Sprint 44 · <activity> 3, <activity> 1 · 4 h/day". */
  title: string;
}

/** One lane per team of the person. */
export interface TeamLane {
  teamId: string;
  team: string;
  bars: SprintBar[];
  /** Where they take part (045/FR-018): Leave, and "not in Sprint 5–6" after the badge. */
  part?: TeamPart;
}

/** Working days with no hours (FR-020). */
export interface Hole {
  start: Day;
  end: Day;
  text: string;
}

/**
 * Days off, merged across the person's teams (045 T023): a band on the person's row, with no text on it. `warning`:
 * a problem to show as a ⚠ (`problem` says it); `status`: not applied yet (edited) or taken off, not applied (removed).
 */
export interface OffBand {
  start: Day;
  end: Day;
  /** "Dec 24 – Jan 1". */
  range: string;
  /** ISO dates, end inclusive: the editor's fields. */
  from: string;
  to: string;
  /** Position in the person's days-off list; none for a removed one. */
  index?: number;
  status?: "edited" | "removed";
  warning?: boolean;
  /** "Off only in Team A. Apply adds it to Team B." or "Feb 15 is after Team A's last sprint (Sprint 46): not written." */
  problem?: string;
  /** "Team A Sprint 44, Team B Iteration 15": what Apply cuts it into. */
  cuts: string;
  /** What hovering the band (or its ⚠) says. */
  title: string;
}

/** One range of days off of a person, as the days-off rows list it (T012); `start` and `end` are ISO dates, end inclusive. */
export interface DaysOffRow {
  start: string;
  end: string;
  /** "Dec 24 – Jan 1 · 6 days". */
  text: string;
  /** One team only (FR-009): "only in Team A". */
  warning?: string;
}

/** A typed part of days off after a team's last sprint: not written (FR-010). */
export interface DaysOffBeyondRow {
  team: string;
  /** "Jan 25 – Feb 3". */
  text: string;
}

/** A team of the person and where they take part (045/FR-018): Leave, and "not in Sprint 5–6" after the badge. */
export interface TeamPart {
  teamId: string;
  team: string;
  /** "not in Sprint 5–6" (the badge names the team); none when they take part in every sprint shown. */
  notIn?: string;
  /** The sprints they take part in, in date order: Leave "from a sprint on" offers them. */
  taking: { sprintId: string; name: string }[];
}

export interface PersonRow {
  id: string;
  name: string;
  teams: string[];
  /** Days over and under the daily target (FR-002), for the line under the name. */
  over: number;
  under: number;
  /** The header: a bar per working day with hours, from the current sprint to the release's end. */
  days: DayBar[];
  holes: Hole[];
  off: OffBand[];
  /** The ranges of the days-off rows: the typed list when the lead changed it, else the merged days read. */
  daysOff: DaysOffRow[];
  /** The lead changed this person's days off (not applied). */
  daysOffEdited: boolean;
  /** Typed parts beyond a team's last sprint. */
  daysOffBeyond: DaysOffBeyondRow[];
  /** One lane per team they take part in or are a member of. */
  lanes: TeamLane[];
}

/** An activity of the editor, in the process's order; `colour` is its index for `activityColor` (none: grey). */
export interface ActivityInfo {
  key: string;
  label: string;
  colour?: number;
}

export interface SharedModel {
  /** One ruler per cadence (teams with the same sprint dates share one). */
  cadences: Cadence[];
  from: Day;
  to: Day;
  today: Day;
  /** The release's last day: a dashed line after it. */
  releaseEnd: Day;
  releaseName: string;
  people: PersonRow[];
  /** The people with holes: the header's "N people with unplanned days". */
  unplanned: number;
  /** The working days of the weeks ("Monday"…), to count days. */
  workingDays?: readonly string[];
  /** The daily target in the project's time unit (`dailyTarget` of `planner.capacity`, 048): the dashed line and the scale (FR-002). */
  dailyTarget: number;
  /** The project's units (048): "h" or "d" in the labels, and the step; none: hours. */
  units?: CapacityUnits;
  /** The key that repeats a step on the same day of the other team sprints (`planner.repeatModifier`, FR-021); default Ctrl. */
  repeatModifier?: "ctrl" | "alt" | "shift";
  /** The activities in the process's order, then any others in use; "" (unassigned) is grey. */
  activities: ActivityInfo[];
}

/** "Sprint 5–6" for consecutive sprints named alike, else "A – B"; several runs are joined by commas. */
export function sprintRunsText(
  names: readonly string[],
  runs: readonly (readonly number[])[],
): string {
  return runs
    .map((run) => {
      const first = names[run[0] ?? 0] ?? "";
      const last = names[run.at(-1) ?? 0] ?? "";
      if (run.length === 1) return first;
      const a = /^(.*?)(\d+)$/.exec(first);
      const b = /^(.*?)(\d+)$/.exec(last);
      return a && b && a[1] === b[1] ? `${first}–${b[2] ?? ""}` : `${first} – ${last}`;
    })
    .join(", ");
}

/** What a repeat reaches, for the readout and the marks (FR-009). */
export interface RepeatView {
  /** "Development +0.5 h/day · 3 sprints"; "Development ⇄ Testing 0.5 h/day · 2 sprints · 1 skipped". */
  text: string;
  /** Sprints that take the step ("personId/teamId/sprintId"). */
  targets: string[];
  /** Sprints skipped, with why ("noActivity" | "past" | "readOnly"). */
  skipped: { key: string; reason: string }[];
}

const SKIP_TEXT: Record<string, string> = {
  noActivity: "does not have the activity",
  past: "past: read-only",
  readOnly: "you cannot write it",
};
export const skipText = (reason: string): string => SKIP_TEXT[reason] ?? reason;

/** The readout of a repeat before the step (FR-009): `sign` is the last step's direction, none before the first. */
export function repeatReadout(input: {
  /** The activity's label, or the two of a drag (left, right). */
  labels: readonly string[];
  targets: number;
  skipped: number;
  sign?: 1 | -1;
  /** The project's time unit and step; default hours, 0.5. */
  time?: Pick<CapacityUnits["time"], "short" | "step">;
}): string {
  const { labels, targets, skipped, sign } = input;
  const { short, step } = input.time ?? { short: "h", step: 0.5 };
  const dir = labels.length > 1 ? "" : sign === 1 ? "+" : sign === -1 ? "−" : "±";
  const name = labels.join(" ⇄ ");
  const count =
    targets === 0
      ? "no other sprint on this day"
      : `${String(targets)} ${targets === 1 ? "sprint" : "sprints"}`;
  const skip = skipped > 0 ? ` · ${String(skipped)} skipped` : "";
  return `${name} ${dir}${String(step)} ${short}/day · ${count}${skip}`;
}

/** What a typed hours field says: a number from 0 to 24 (a comma is a point); `undefined` when it is not one. */
export function parseHours(raw: string): number | undefined {
  const t = raw.trim().replace(",", ".");
  if (t === "") return undefined;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 && n <= 24 ? Math.round(n * 100) / 100 : undefined;
}

/** One row of the exact-hours card: the activity and its typed hours per day. */
export interface ExactRow {
  key: string;
  text: string;
}

/** The hours the card's rows hold: rows at 0 leave the sprint; `undefined` while a field is not a number. */
export function exactHours(rows: readonly ExactRow[]): Record<string, number> | undefined {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const h = parseHours(r.text);
    if (h === undefined) return undefined;
    if (h > 0) out[r.key] = h;
  }
  return out;
}

/** The two days of a drag, first to last. */
export const orderedDays = (a: Day, b: Day): { first: Day; last: Day } => ({
  first: Math.min(a, b),
  last: Math.max(a, b),
});

/** One day of the calendar popover (T024). */
export interface CalendarDay {
  day: Day;
  /** Day of the month. */
  date: number;
  weekend: boolean;
  /** Before today or after the board's last day: not editable. */
  outside: boolean;
  today: boolean;
  /** The band that covers it: as read (`off`), added or changed (`edited`), taken off (`removed`). */
  status?: "off" | "edited" | "removed";
  /** A problem on its band: a dot. */
  warning?: boolean;
  /** The band's position in the person's list (none for a removed one). */
  index?: number;
}

export interface CalendarMonth {
  key: string;
  /** "December 2026". */
  title: string;
  /** Empty cells before the 1st (the week starts on Monday). */
  lead: number;
  days: CalendarDay[];
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DAY_MS = 86_400_000;

/** The months from `from` to `to`, each day with the status of the band that covers it. */
export function calendarMonths(input: {
  from: Day;
  to: Day;
  today: Day;
  bands: readonly OffBand[];
}): CalendarMonth[] {
  const { from, to, today, bands } = input;
  const start = new Date(from * DAY_MS);
  const out: CalendarMonth[] = [];
  let y = start.getUTCFullYear();
  let m = start.getUTCMonth();
  for (;;) {
    const first = Math.round(Date.UTC(y, m, 1) / DAY_MS);
    if (first > to) break;
    const count = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const days: CalendarDay[] = [];
    for (let i = 0; i < count; i++) {
      const day = first + i;
      // A removed band never hides one that stands.
      const band =
        bands.find((b) => b.status !== "removed" && b.start <= day && day < b.end) ??
        bands.find((b) => b.start <= day && day < b.end);
      const wd = (((day + 4) % 7) + 7) % 7;
      days.push({
        day,
        date: i + 1,
        weekend: wd === 0 || wd === 6,
        outside: day < today || day > to,
        today: day === today,
        ...(band ? { status: band.status ?? ("off" as const) } : {}),
        ...(band?.warning ? { warning: true } : {}),
        ...(band?.index === undefined ? {} : { index: band.index }),
      });
    }
    const wd = (((first + 4) % 7) + 7) % 7;
    out.push({
      key: `${String(y)}-${String(m + 1)}`,
      title: `${MONTHS[m] ?? ""} ${String(y)}`,
      lead: (wd + 6) % 7,
      days,
    });
    m++;
    if (m > 11) {
      m = 0;
      y++;
    }
  }
  return out;
}
