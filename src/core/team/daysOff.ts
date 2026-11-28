import type { CapacityAnswer } from "../answers";

// The days off of the current sprint (015 US4, FR-011; API-TEAM-15, API-TEAM-18, API-TEAM-19):
// the Capacity page (per member) and the team days off, read per team. Pure: dates only. A range
// is whole days in UTC and `end` is the last day off, inclusive (API-TEAM-19). Nothing here
// knows the timeline: the axis takes `axisDaysOff` like a weekend, the sections take `byPerson`.

export interface DayRange {
  start: string;
  end: string;
}

/** A person as the Capacity and the members reads give them. */
export interface DaysOffPerson {
  id?: string;
  uniqueName?: string;
}

/** What was read of one team for its current sprint; `undefined` is unreadable (silent). */
export interface TeamDaysOffRead {
  /** The Capacity page; a 404 is an empty one, not `undefined` (API-TEAM-18). */
  capacity: CapacityAnswer | undefined;
  /** The team days off; a 404 is an empty list. */
  teamDaysOff: readonly DayRange[] | undefined;
  /** The current sprint's dates: days outside it are dropped ("current sprint only"). */
  sprint?: { start: string; finish: string };
  /** The people known to belong to the team: a team day off of this team alone is theirs. */
  members?: readonly DaysOffPerson[];
}

export interface DaysOff {
  /** ISO dates (`YYYY-MM-DD`, sorted) by person key: the identity id, else the sign-in name. */
  byPerson: ReadonlyMap<string, readonly string[]>;
  /** Another identifier (sign-in name or id, lower-cased) → the person's key. */
  aliases: ReadonlyMap<string, string>;
  /** A team day off of every team read: a day off of the axis, like a weekend. */
  axisDaysOff: readonly string[];
}

export const NO_DAYS_OFF: DaysOff = {
  byPerson: new Map(),
  aliases: new Map(),
  axisDaysOff: [],
};

const DAY_MS = 86_400_000;
/** No range is walked beyond this many days: a bogus answer cannot make a huge list. */
const MAX_DAYS = 366;

const isoDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** The UTC day of a moment (`YYYY-MM-DD…` or a full timestamp); undefined when it is neither. */
function utcDay(text: string): number | undefined {
  const t = Date.parse(text);
  if (Number.isNaN(t)) return undefined;
  return Math.floor(t / DAY_MS) * DAY_MS;
}

/** Every day of the ranges (both ends in), cut to the sprint when its dates are known. */
export function expandRanges(
  ranges: readonly DayRange[],
  sprint?: { start: string; finish: string },
): string[] {
  const lo = sprint ? utcDay(sprint.start) : undefined;
  const hi = sprint ? utcDay(sprint.finish) : undefined;
  const out = new Set<string>();
  for (const r of ranges) {
    const a = utcDay(r.start);
    const b = utcDay(r.end);
    if (a === undefined || b === undefined) continue;
    const from = lo === undefined ? a : Math.max(a, lo);
    const to = hi === undefined ? b : Math.min(b, hi);
    for (let t = from, n = 0; t <= to && n < MAX_DAYS; t += DAY_MS, n++) out.add(isoDay(t));
  }
  return [...out].sort();
}

const lower = (s: string | undefined): string => (s ?? "").trim().toLowerCase();

/** The person's key: the identity id, else the sign-in name; undefined for neither. */
export function personKey(p: DaysOffPerson): string | undefined {
  return lower(p.id) || lower(p.uniqueName) || undefined;
}

/** One person's days off: matched by identity id first, then by sign-in name. */
export function daysOffOf(daysOff: DaysOff, p: DaysOffPerson): readonly string[] {
  for (const k of [lower(p.id), lower(p.uniqueName)]) {
    if (!k) continue;
    const found = daysOff.byPerson.get(k) ?? daysOff.byPerson.get(daysOff.aliases.get(k) ?? "");
    if (found) return found;
  }
  return [];
}

/**
 * The days off of the teams read. A team whose Capacity or team days off could not be read gives
 * nothing, silently (constitution II) and does not count as a team read. A team day off of every
 * team read is an axis day off (none while `pending`: a team still loads); one only some teams
 * have is a day off of those teams' members (the Capacity's and the `members` known). Days off of
 * a member come from the Capacity.
 */
export function buildDaysOff(
  teams: readonly TeamDaysOffRead[],
  options: { pending?: boolean } = {},
): DaysOff {
  // A failed team is left out of "every team" on purpose: its read is unknown, not "no day off",
  // and counting it as a team without days off would empty the axis whenever one read fails.
  // A team still loading is different: it will answer, so until then no day is an axis day off
  // (`pending`); the members still get their team's days (an intersection of the teams read so
  // far would show another team's days off to everyone).
  const read = teams.filter((t) => t.capacity !== undefined && t.teamDaysOff !== undefined);
  const teamDays = read.map((t) => new Set(expandRanges(t.teamDaysOff ?? [], t.sprint)));
  const first = teamDays[0];
  const axis =
    first && !options.pending
      ? [...first].filter((d) => teamDays.every((s) => s.has(d))).sort()
      : [];
  const everyone = new Set(axis);

  const people = new Map<string, Set<string>>();
  const aliases = new Map<string, string>();
  const add = (p: DaysOffPerson, days: Iterable<string>): void => {
    const id = lower(p.id);
    const name = lower(p.uniqueName);
    const key =
      (id && people.has(id) ? id : undefined) ??
      (id ? aliases.get(id) : undefined) ??
      (name ? (aliases.get(name) ?? (people.has(name) ? name : undefined)) : undefined) ??
      (id || name);
    if (!key) return;
    for (const other of [id, name]) if (other && other !== key) aliases.set(other, key);
    const set = people.get(key) ?? new Set<string>();
    people.set(key, set);
    for (const d of days) set.add(d);
  };

  read.forEach((t, i) => {
    const own = [...(teamDays[i] ?? [])].filter((d) => !everyone.has(d));
    for (const m of t.capacity?.teamMembers ?? []) {
      const person = {
        id: m.teamMember.id,
        uniqueName: m.teamMember.uniqueName,
      };
      add(person, [...expandRanges(m.daysOff ?? [], t.sprint), ...own]);
    }
    if (own.length > 0) for (const m of t.members ?? []) add(m, own);
  });

  const byPerson = new Map<string, readonly string[]>();
  for (const [key, set] of people) if (set.size > 0) byPerson.set(key, [...set].sort());
  return { byPerson, aliases, axisDaysOff: axis };
}
