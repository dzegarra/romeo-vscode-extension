// Shared capacity, part 1 (045/FR-001–FR-003): a person's totals per working day read from the Team Sprint
// capacities, periods made by merging equal consecutive days, proposals for days with no entry, and period
// edits. Pure. Activities are opaque keys ("" is the unassigned activity); nothing here knows a process.
// The per-person demand, the split per day and the diff are part 2.
import { DEFAULT_WORKING_DAYS, dayToIso, weekdayOf, type Day } from "../dates";
import type { DayRange } from "../../team/daysOff";
import { expandRanges } from "../../team/daysOff";
import { itemsOfPersonIn, type LoadItem } from "./load";
import { takesPartIn, type SprintPeople } from "./participation";
import { daysOffInSprint, mergedDaysOff } from "./sharedDaysOff";

/** A Team Sprint capacity as read: the team's sprint dates (end inclusive) and who has an entry. */
export interface TeamSprintRead {
  teamId: string;
  sprintId: string;
  start: Day;
  end: Day;
  people: SprintPeople;
}

/** Hours per day by activity. */
export type Hours = Record<string, number>;

/** One working day of a person: the total, each team's part of each activity, and whether it is a proposal. */
export interface DayTotal {
  hours: Hours;
  /** activity → team → hours per day. */
  parts: Record<string, Record<string, number>>;
  proposed: boolean;
}

/** A person's totals by ISO working day (only days where they take part, or a proposal covers). */
export interface PersonTotals {
  personId: string;
  byDay: Record<string, DayTotal>;
}

/** A date range (end inclusive, both working days) with hours per activity. */
export interface Period extends DayRange {
  hours: Hours;
  parts?: Record<string, Record<string, number>>;
  proposed?: boolean;
  /** Made or changed by the lead in the screen. */
  edited?: boolean;
}

const WEEKDAY_NAMES = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];
const round1 = (v: number): number => Math.round(v * 10) / 10;

/** The working days of `[from, to]` (inclusive), by the team's working-day names. */
export function workingDayList(
  from: Day,
  to: Day,
  workingDays: readonly string[] = DEFAULT_WORKING_DAYS,
): Day[] {
  const names = new Set(workingDays.map((d) => d.toLowerCase()));
  const out: Day[] = [];
  for (let d = from; d <= to; d++) if (names.has(WEEKDAY_NAMES[weekdayOf(d)] ?? "")) out.push(d);
  return out;
}

/**
 * Totals per person from `from` to `to` (FR-001): on each working day, the sum over the Team Sprint capacities
 * covering it and the person takes part in (FR-004), with each team's part. Days off are not taken away here.
 */
export function totalsOf(input: {
  capacities: readonly TeamSprintRead[];
  from: Day;
  to: Day;
  workingDays?: readonly string[];
}): Record<string, PersonTotals> {
  const result: Record<string, PersonTotals> = {};
  const days = workingDayList(input.from, input.to, input.workingDays);
  for (const cap of input.capacities) {
    for (const [personId, entry] of Object.entries(cap.people)) {
      if (!takesPartIn(cap.people, personId)) continue;
      const totals = (result[personId] ??= { personId, byDay: {} });
      for (const day of days) {
        if (day < cap.start || day > cap.end) continue;
        const total = (totals.byDay[dayToIso(day)] ??= { hours: {}, parts: {}, proposed: false });
        for (const [activity, h] of Object.entries(entry.activities)) {
          total.hours[activity] = (total.hours[activity] ?? 0) + h;
          const part = (total.parts[activity] ??= {});
          part[cap.teamId] = (part[cap.teamId] ?? 0) + h;
        }
      }
    }
  }
  return result;
}

const sameRecord = (a: Record<string, number>, b: Record<string, number>): boolean => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if ((a[k] ?? 0) !== (b[k] ?? 0)) return false;
  return true;
};
const samePartsOf = (
  a: Record<string, Record<string, number>> | undefined,
  b: Record<string, Record<string, number>> | undefined,
): boolean => {
  const x = a ?? {};
  const y = b ?? {};
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  for (const k of keys) if (!sameRecord(x[k] ?? {}, y[k] ?? {})) return false;
  return true;
};

/** What one working day holds: a read, proposed or edited value (the edited ones carry no parts). */
type DayValue = DayTotal & { edited?: boolean };

const sameValue = (a: DayValue, b: DayValue): boolean =>
  a.proposed === b.proposed &&
  (a.edited ?? false) === (b.edited ?? false) &&
  sameRecord(a.hours, b.hours) &&
  samePartsOf(a.parts, b.parts);

/**
 * Periods (FR-001): equal consecutive working days merged; a working day with no value ends a period. Weekends
 * and days off of the team do not break one: only working days are looked at, `days` being the working days.
 */
export function periodsOf(
  byDay: Readonly<Record<string, DayValue>>,
  days: readonly Day[],
): Period[] {
  const periods: Period[] = [];
  let open: { period: Period; value: DayValue } | undefined;
  for (const day of days) {
    const iso = dayToIso(day);
    const value = byDay[iso];
    if (value === undefined) {
      open = undefined;
      continue;
    }
    if (open && sameValue(open.value, value)) {
      open.period.end = iso;
      continue;
    }
    const period: Period = {
      start: iso,
      end: iso,
      hours: { ...value.hours },
      ...(Object.keys(value.parts).length > 0 ? { parts: structuredClone(value.parts) } : {}),
      ...(value.proposed ? { proposed: true } : {}),
      ...(value.edited ? { edited: true } : {}),
    };
    periods.push(period);
    open = { period, value };
  }
  return periods;
}

/** The periods of a person from `from` to `to` as read (no proposal). */
export function readPeriods(input: {
  totals: PersonTotals | undefined;
  from: Day;
  to: Day;
  workingDays?: readonly string[];
}): Period[] {
  return periodsOf(
    input.totals?.byDay ?? {},
    workingDayList(input.from, input.to, input.workingDays),
  );
}

/** The average of the person's daily totals in their last `count` past sprints; undefined with none. */
export function pastAverage(input: {
  past: readonly TeamSprintRead[];
  personId: string;
  today: Day;
  count?: number;
  workingDays?: readonly string[];
}): DayTotal | undefined {
  const { past, personId, today } = input;
  const mine = past
    .filter((c) => c.end < today && takesPartIn(c.people, personId))
    .sort((a, b) => a.end - b.end);
  // The last sprints of the person, one per sprint id (two teams' sprints may share an id).
  const sprintIds = [...new Set(mine.map((c) => c.sprintId))].slice(-(input.count ?? 3));
  const used = mine.filter((c) => sprintIds.includes(c.sprintId));
  if (used.length === 0) return undefined;
  const from = Math.min(...used.map((c) => c.start));
  const to = Math.max(...used.map((c) => c.end));
  const byDay = totalsOf({ capacities: used, from, to, workingDays: input.workingDays })[personId]
    ?.byDay;
  const values = Object.values(byDay ?? {});
  if (values.length === 0) return undefined;
  const hours: Hours = {};
  const parts: Record<string, Record<string, number>> = {};
  for (const v of values) {
    for (const [a, h] of Object.entries(v.hours)) hours[a] = (hours[a] ?? 0) + h;
    for (const [a, byTeam] of Object.entries(v.parts))
      for (const [t, h] of Object.entries(byTeam)) {
        const p = (parts[a] ??= {});
        p[t] = (p[t] ?? 0) + h;
      }
  }
  for (const a of Object.keys(hours)) hours[a] = round1((hours[a] ?? 0) / values.length);
  for (const byTeam of Object.values(parts))
    for (const t of Object.keys(byTeam)) byTeam[t] = round1((byTeam[t] ?? 0) / values.length);
  return { hours, parts, proposed: true };
}

/**
 * Proposals (FR-002): a working day from `from` to `to` with no entry takes the value of the day before it in
 * the release (read or proposed); with none before, the average of the last 3 past sprints. `memberTeams`
 * (the planner teams the person belongs to) are named with 0 h in the average's parts. Nothing to propose: the
 * day stays empty.
 */
export function withProposals(input: {
  totals: PersonTotals | undefined;
  personId: string;
  from: Day;
  to: Day;
  past?: readonly TeamSprintRead[];
  memberTeams?: readonly string[];
  workingDays?: readonly string[];
}): Record<string, DayTotal> {
  const days = workingDayList(input.from, input.to, input.workingDays);
  const byDay: Record<string, DayTotal> = { ...input.totals?.byDay };
  let average: DayTotal | undefined | null = null;
  let previous: DayTotal | undefined;
  for (const day of days) {
    const iso = dayToIso(day);
    const read = byDay[iso];
    if (read !== undefined) {
      previous = read;
      continue;
    }
    let source = previous;
    if (source === undefined) {
      if (average === null) {
        average = pastAverage({
          past: input.past ?? [],
          personId: input.personId,
          today: input.from,
          ...(input.workingDays ? { workingDays: input.workingDays } : {}),
        });
        if (average)
          for (const byTeam of Object.values(average.parts))
            for (const t of input.memberTeams ?? []) byTeam[t] ??= 0;
      }
      source = average;
    }
    if (source === undefined) continue;
    const proposal: DayTotal = {
      hours: { ...source.hours },
      parts: structuredClone(source.parts),
      proposed: true,
    };
    byDay[iso] = proposal;
    previous = proposal;
  }
  return byDay;
}

/** A change of the lead over the read periods, kept in the screen until Apply (FR-003). Hours are typed. */
export type PeriodEdit =
  /** A period from `start` (a sprint start) to `end` with the typed hours (none: the hours it replaces). */
  | { kind: "add"; start: string; end: string; hours?: Hours }
  /** The period that starts on `start`: its new range and/or hours. */
  | { kind: "change"; start: string; newStart?: string; end?: string; hours?: Hours }
  /** The period that starts on `start`: its days take the period before. */
  | { kind: "remove"; start: string };

/**
 * The edits on top of the periods read (FR-003), in the order made. A new period overrides the days it covers; a
 * removed one (or the days a change leaves) takes the period before, else stays empty. The result is merged again.
 */
export function applyPeriodEdits(input: {
  periods: readonly Period[];
  edits: readonly PeriodEdit[];
  from: Day;
  to: Day;
  workingDays?: readonly string[];
}): Period[] {
  const days = workingDayList(input.from, input.to, input.workingDays);
  const isos = days.map(dayToIso);
  const byDay: Record<string, DayValue> = {};
  const paint = (periods: readonly Period[]): void => {
    for (const p of periods)
      for (const iso of isos)
        if (iso >= p.start && iso <= p.end)
          byDay[iso] = {
            hours: { ...p.hours },
            parts: p.parts ? structuredClone(p.parts) : {},
            proposed: p.proposed ?? false,
            ...(p.edited ? { edited: true } : {}),
          };
  };
  paint(input.periods);

  const periodAt = (start: string): Period | undefined =>
    periodsOf(byDay, days).find((p) => p.start === start);
  /** The days of the range take the value of the day before the range (none: emptied). */
  const fillFromBefore = (start: string, end: string): void => {
    const before = [...isos].reverse().find((i) => i < start && byDay[i] !== undefined);
    const value = before === undefined ? undefined : byDay[before];
    for (const iso of isos)
      if (iso >= start && iso <= end) {
        if (value) byDay[iso] = structuredClone(value);
        else delete byDay[iso];
      }
  };
  const replacedHours = (start: string): Hours =>
    byDay[isos.find((i) => i >= start) ?? ""]?.hours ?? {};

  for (const edit of input.edits) {
    if (edit.kind === "remove") {
      const p = periodAt(edit.start);
      if (p) fillFromBefore(p.start, p.end);
    } else if (edit.kind === "add") {
      const hours = edit.hours ?? replacedHours(edit.start);
      paint([{ start: edit.start, end: edit.end, hours, edited: true }]);
    } else {
      const p = periodAt(edit.start);
      if (!p) continue;
      const hours = edit.hours ?? p.hours;
      const start = edit.newStart ?? p.start;
      const end = edit.end ?? p.end;
      fillFromBefore(p.start, p.end);
      paint([{ start, end, hours, edited: true }]);
    }
  }
  return periodsOf(byDay, days);
}

/** The dates a period may start on (FR-003): the sprint starts of the person's teams within the release. */
export function periodStartOptions(input: {
  capacities: readonly TeamSprintRead[];
  personId: string;
  from: Day;
  to: Day;
}): string[] {
  const starts = new Set<string>();
  for (const c of input.capacities) {
    if (!takesPartIn(c.people, input.personId)) continue;
    if (c.start >= input.from && c.start <= input.to) starts.add(dayToIso(c.start));
  }
  return [...starts].sort();
}

// ---- Part 2: demand, split per day, value per Team Sprint capacity and the diff (FR-005–FR-007, FR-011)

/** Why a Team Sprint capacity is not written (the writer adds "forbidden"). */
export type LeftOut = "noDates" | "projected" | "noSprint" | "forbidden";

/** A team sprint to split over: its capacity as read plus what the demand and the days need. */
export interface SplitSprint extends TeamSprintRead {
  /**
   * The sprint's work by the project's mode (Task hours: Tasks; estimates: PBIs). None (mode Off): no demand,
   * an equal split. Work assigned to someone who takes no part there (`assignedOutside`) is in no one's demand.
   */
  items?: readonly LoadItem[];
  teamDaysOff?: readonly DayRange[];
  workingDays?: readonly string[];
  /** People who join here (FR-018): in `people` for the split, but with no entry yet, so the diff writes one. */
  joined?: readonly string[];
  /** People who leave here (FR-018): their entries as read; no longer in `people`, the diff removes them. */
  left?: SprintPeople;
  /** Set by the caller when the sprint cannot be written (no dates, projected, not created). */
  leftOut?: Exclude<LeftOut, "forbidden">;
}

/** A person as a Team Sprint capacity holds them. */
export interface CapacityPerson {
  activities: Record<string, number>;
  daysOff: DayRange[];
}

/** One person's change in one Team Sprint capacity (FR-011). */
export interface CapacityDiff {
  teamId: string;
  sprintId: string;
  personId: string;
  old: CapacityPerson;
  new: CapacityPerson;
  /** Activities whose split had no demand to go by (an equal share). */
  equalActivities?: string[];
  leftOut?: LeftOut;
  /** The entry is taken off the page (a leave, FR-018): `new` is empty. Undone, `old` is written back. */
  remove?: true;
}

const isUnassigned = (i: LoadItem): boolean => i.assignee === undefined || i.assignee === "";

/** The days of the sprint that count: working days in `[from, to]`, team days off taken away. */
function sprintDays(sprint: SplitSprint, from: Day, to: Day): Day[] {
  const off = new Set(expandRanges(sprint.teamDaysOff ?? []));
  return workingDayList(
    Math.max(from, sprint.start),
    Math.min(to, sprint.end),
    sprint.workingDays,
  ).filter((d) => !off.has(dayToIso(d)));
}

/**
 * A person's demand in a team sprint for an activity (FR-005): their own open and done work of it + the team's
 * unassigned work of it ÷ the people taking part with hours in it. Work of people taking no part is nobody's.
 */
export function demandOf(input: {
  sprint: SplitSprint;
  personId: string;
  activity: string;
}): number {
  const { sprint, personId, activity } = input;
  const items = (sprint.items ?? []).filter((i) => i.category !== "Removed");
  const own = itemsOfPersonIn(items, personId, activity).reduce((s, i) => s + (i.amount ?? 0), 0);
  const unassigned = items
    .filter((i) => isUnassigned(i) && (i.activity ?? "") === activity)
    .reduce((s, i) => s + (i.amount ?? 0), 0);
  const sharing = Object.values(sprint.people).filter(
    (p) => (p.activities[activity] ?? 0) > 0,
  ).length;
  return own + (sharing > 0 ? unassigned / sharing : 0);
}

/**
 * The value of each person's activities per Team Sprint capacity (FR-006, FR-007): the person's hours on each
 * working day from `today` to `to` (their periods) are shared among the teams in play that day (sprint covers it,
 * they take part, working day, no team day off) by demand per day, equally when the demand is 0 or unknown; the
 * value is the average of the shares over the sprint's days, one decimal. The person's days off and a team's
 * days off are not counted (Azure DevOps takes them away itself).
 * Result: sprintKey(teamId, sprintId) → person → activity → h/day, plus the activities split equally.
 */
export function splitPerson(input: {
  sprints: readonly SplitSprint[];
  personId: string;
  periods: readonly Period[];
  today: Day;
  to: Day;
}): { values: Map<string, Hours>; equal: Map<string, Set<string>> } {
  const { personId, periods, today, to } = input;
  const sprints = input.sprints.filter(
    (s) => !s.leftOut && takesPartIn(s.people, personId) && s.end >= today,
  );
  const personOff = new Set(
    expandRanges(sprints.flatMap((s) => s.people[personId]?.daysOff ?? [])),
  );
  const days = sprints.map((s) => new Set(sprintDays(s, today, to)));
  const perDay = (s: SplitSprint, index: number, activity: string): number =>
    demandOf({ sprint: s, personId, activity }) / Math.max(1, days[index]!.size);
  const sums = new Map<string, Hours>();
  const counts = new Map<string, number>();
  const equal = new Map<string, Set<string>>();
  const key = (s: TeamSprintRead): string => `${s.teamId}/${s.sprintId}`;
  for (let day = today; day <= to; day++) {
    const iso = dayToIso(day);
    if (personOff.has(iso)) continue;
    const period = periods.find((p) => iso >= p.start && iso <= p.end);
    if (!period) continue;
    const inPlay = sprints.map((_, i) => i).filter((i) => days[i]!.has(day));
    if (inPlay.length === 0) continue;
    for (const i of inPlay) counts.set(key(sprints[i]!), (counts.get(key(sprints[i]!)) ?? 0) + 1);
    for (const [activity, hours] of Object.entries(period.hours)) {
      const demands = inPlay.map((i) => perDay(sprints[i]!, i, activity));
      const sum = demands.reduce((a, b) => a + b, 0);
      inPlay.forEach((i, n) => {
        const k = key(sprints[i]!);
        const share = sum > 0 ? (hours * (demands[n] ?? 0)) / sum : hours / inPlay.length;
        const acc = sums.get(k) ?? {};
        acc[activity] = (acc[activity] ?? 0) + share;
        sums.set(k, acc);
        if (sum === 0 && inPlay.length > 1) {
          const e = equal.get(k) ?? new Set<string>();
          e.add(activity);
          equal.set(k, e);
        }
      });
    }
  }
  const values = new Map<string, Hours>();
  for (const [k, acc] of sums) {
    const n = counts.get(k) ?? 1;
    values.set(k, Object.fromEntries(Object.entries(acc).map(([a, h]) => [a, round1(h / n)])));
  }
  return { values, equal };
}

/**
 * What Apply would change (FR-011): one diff per person and Team Sprint capacity whose activities change; the
 * split activities replaced, the others kept, the days off as typed (`daysOff`) or copied from the person's other
 * teams (FR-009, FR-010), from `today` on.
 * A sprint that cannot be written gives one diff per person with `new` = `old` and the reason. Never an empty
 * activity list (API-TEAM-23): 0 h of the unassigned activity then.
 */
export function capacityDiff(input: {
  sprints: readonly SplitSprint[];
  /** Each person's periods after the proposals and the edits. */
  periods: Readonly<Record<string, readonly Period[]>>;
  /** Days off typed per person (the whole list of the person), replacing theirs. */
  daysOff?: Readonly<Record<string, readonly DayRange[]>>;
  today: Day;
  to: Day;
}): CapacityDiff[] {
  const out: CapacityDiff[] = [];
  const persons = new Set<string>(input.sprints.flatMap((s) => Object.keys(s.people)));
  const splits = new Map<string, ReturnType<typeof splitPerson>>();
  for (const personId of persons)
    splits.set(
      personId,
      splitPerson({
        sprints: input.sprints,
        personId,
        periods: input.periods[personId] ?? [],
        today: input.today,
        to: input.to,
      }),
    );
  for (const s of input.sprints) {
    for (const [personId, entry] of Object.entries(s.people)) {
      if (!takesPartIn(s.people, personId)) continue;
      const joined = s.joined?.includes(personId) ?? false;
      // A joined person has no entry yet: the diff starts from nothing.
      const old: CapacityPerson = joined
        ? { activities: {}, daysOff: [] }
        : {
            activities: { ...entry.activities },
            daysOff: entry.daysOff.map((r) => ({ ...r })),
          };
      const base = { teamId: s.teamId, sprintId: s.sprintId, personId, old };
      if (s.leftOut) {
        out.push({ ...base, new: structuredClone(old), leftOut: s.leftOut });
        continue;
      }
      const k = `${s.teamId}/${s.sprintId}`;
      const split = splits.get(personId)?.values.get(k);
      const activities = joined ? {} : { ...entry.activities };
      for (const [a, h] of Object.entries(split ?? {}))
        if (h > 0 || a in activities) activities[a] = h;
      if (Object.keys(activities).length === 0) activities[""] = 0;
      const typed = input.daysOff?.[personId];
      const daysOff =
        s.end < input.today
          ? entry.daysOff
          : daysOffInSprint({
              sprint: s,
              sprints: input.sprints.filter((x) => !x.leftOut),
              personId,
              ...(typed ? { edit: typed } : {}),
            });
      const same =
        Object.keys(activities).length === Object.keys(old.activities).length &&
        Object.entries(activities).every(([a, h]) => old.activities[a] === h) &&
        daysOff === entry.daysOff;
      if (same && !joined) continue;
      const equal = [...(splits.get(personId)?.equal.get(k) ?? [])];
      out.push({
        ...base,
        new: { activities, daysOff: structuredClone(daysOff) },
        ...(equal.length > 0 ? { equalActivities: equal } : {}),
      });
    }
    // Leaves: the entry goes off the page; a sprint that cannot be written keeps it.
    for (const [personId, entry] of Object.entries(s.left ?? {})) {
      if (!takesPartIn(s.left ?? {}, personId)) continue;
      const old: CapacityPerson = {
        activities: { ...entry.activities },
        daysOff: entry.daysOff.map((r) => ({ ...r })),
      };
      const base = { teamId: s.teamId, sprintId: s.sprintId, personId, old };
      if (s.leftOut) out.push({ ...base, new: structuredClone(old), leftOut: s.leftOut });
      else out.push({ ...base, new: { activities: {}, daysOff: [] }, remove: true });
    }
  }
  return out;
}

// ---- Unplanned days (FR-020)

/** A run of working days with no hours for a person, and the sprint(s) (by id, in date order) it falls in. */
export interface UnplannedRange extends DayRange {
  sprintIds: string[];
}

export interface UnplannedDays {
  /** Only people with at least one hole. */
  byPerson: Record<string, UnplannedRange[]>;
  /** The people with holes, for the header. */
  count: number;
}

/**
 * Unplanned days (FR-020): from `from` to `to`, the working days on which a member of a planner team has no
 * hours in any team sprint, neither read nor edited. A proposal does not count (only read or edited values do);
 * the person's days off (`daysOffEdits` replace the ones read) and the team days off are not holes and do not
 * break a range. Consecutive holes form a range, named by the sprints of the person's teams that cover it.
 */
export function unplannedDays(input: {
  capacities: readonly SplitSprint[];
  /** Planner team ids by person. */
  memberTeams: Readonly<Record<string, readonly string[]>>;
  from: Day;
  to: Day;
  edits?: Readonly<Record<string, readonly PeriodEdit[]>>;
  daysOffEdits?: Readonly<Record<string, readonly DayRange[]>>;
  workingDays?: readonly string[];
}): UnplannedDays {
  const { capacities, from, to } = input;
  const days = workingDayList(from, to, input.workingDays);
  const totals = totalsOf({
    capacities,
    from,
    to,
    ...(input.workingDays ? { workingDays: input.workingDays } : {}),
  });
  const byPerson: Record<string, UnplannedRange[]> = {};
  for (const [personId, teams] of Object.entries(input.memberTeams)) {
    const mine = capacities.filter(
      (c) => teams.includes(c.teamId) || takesPartIn(c.people, personId),
    );
    const read = readPeriods({
      totals: totals[personId],
      from,
      to,
      ...(input.workingDays ? { workingDays: input.workingDays } : {}),
    });
    const planned = applyPeriodEdits({
      periods: read,
      edits: input.edits?.[personId] ?? [],
      from,
      to,
      ...(input.workingDays ? { workingDays: input.workingDays } : {}),
    }).filter((p) => !p.proposed);
    const off = new Set(
      expandRanges(input.daysOffEdits?.[personId] ?? mergedDaysOff(mine, personId)),
    );
    const ranges: UnplannedRange[] = [];
    let open: UnplannedRange | undefined;
    for (const day of days) {
      const iso = dayToIso(day);
      const covering = mine
        .filter((c) => c.start <= day && day <= c.end)
        .sort((x, y) => x.start - y.start || x.end - y.end);
      const teamOff =
        covering.length > 0 &&
        covering.every((c) => expandRanges(c.teamDaysOff ?? []).includes(iso));
      if (off.has(iso) || teamOff) continue;
      if (planned.some((p) => p.start <= iso && iso <= p.end)) {
        open = undefined;
        continue;
      }
      if (!open) {
        open = { start: iso, end: iso, sprintIds: [] };
        ranges.push(open);
      }
      open.end = iso;
      for (const c of covering)
        if (!open.sprintIds.includes(c.sprintId)) open.sprintIds.push(c.sprintId);
    }
    if (ranges.length > 0) byPerson[personId] = ranges;
  }
  return { byPerson, count: Object.keys(byPerson).length };
}
