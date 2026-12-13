// Members capacity, direct edits (045/FR-001, FR-006, FR-007, FR-009, FR-013, FR-020): a person's day totals per
// activity read from the Team Sprint capacities, the unplanned days, the steps and limits of a drag or a wheel on
// a bar, the sprints a repeat reaches, and the diff Apply would write from the typed edits. Pure. Activities are
// opaque keys ("" is the unassigned activity); nothing here knows a process.
import { DEFAULT_WORKING_DAYS, dayToIso, weekdayOf, type Day } from "../dates";
import type { DayRange } from "../../team/daysOff";
import { expandRanges } from "../../team/daysOff";
import { takesPartIn, type JoinEdit, type LeaveEdit, type SprintPeople } from "./participation";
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

/** Two lists of activities with the same hours (an activity at 0 h or missing counts the same). */
export function sameHours(a: Hours, b: Hours | undefined): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b ?? {})]);
  return [...keys].every((k) => Math.abs((a[k] ?? 0) - (b?.[k] ?? 0)) < 0.001);
}

/** One working day of a person: the total per activity, and each team's part of each activity. */
export interface DayTotal {
  hours: Hours;
  /** activity → team → hours per day. */
  parts: Record<string, Record<string, number>>;
}

/** A person's totals by ISO working day (only days where they take part). */
export interface PersonTotals {
  personId: string;
  byDay: Record<string, DayTotal>;
}

/** The edits of the screen that Apply turns into writes (045 plan, Data). */
export interface SharedEdits {
  /** Person → "teamId/sprintId" → activity → h/day: the whole list of that person in that sprint. */
  hours: Record<string, Record<string, Hours>>;
  /** Person → the whole list of their days off. */
  daysOff: Record<string, DayRange[]>;
  join: JoinEdit[];
  leave: LeaveEdit[];
}

export const sprintKey = (s: { teamId: string; sprintId: string }): string =>
  `${s.teamId}/${s.sprintId}`;

const WEEKDAY_NAMES = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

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

/** A team sprint to total or write: its capacity as read plus what the days and the membership need. */
export interface EditSprint extends TeamSprintRead {
  teamDaysOff?: readonly DayRange[];
  workingDays?: readonly string[];
  /** People who join here (FR-018): in `people`, but with no entry yet, so the diff writes one. */
  joined?: readonly string[];
  /** People who leave here (FR-018): their entries as read; no longer in `people`, the diff removes them. */
  left?: SprintPeople;
  /** Set by the caller when the sprint cannot be written (no dates, projected, not created). */
  leftOut?: Exclude<LeftOut, "forbidden">;
}

/** Why a Team Sprint capacity is not written (the writer adds "forbidden"). */
export type LeftOut = "noDates" | "projected" | "noSprint" | "forbidden";

/** The start of the sprint that covers `today` (the earliest, with several teams); `today` when none does. */
export function currentSprintStart(capacities: readonly TeamSprintRead[], today: Day): Day {
  const covering = capacities.filter((c) => c.start <= today && today <= c.end);
  return covering.length > 0 ? Math.min(...covering.map((c) => c.start)) : today;
}

/** The capacities with the edited hours in place of the ones read (the whole list of a person in a sprint). */
export function withEditedHours<T extends TeamSprintRead>(
  capacities: readonly T[],
  hours: Readonly<Record<string, Readonly<Record<string, Hours>>>> | undefined,
): T[] {
  if (!hours) return [...capacities];
  return capacities.map((c) => {
    const people: SprintPeople = { ...c.people };
    for (const [personId, bySprint] of Object.entries(hours)) {
      const edited = bySprint[sprintKey(c)];
      const entry = people[personId];
      if (edited && entry) people[personId] = { ...entry, activities: { ...edited } };
    }
    return { ...c, people };
  });
}

const offDays = (
  c: EditSprint,
  personId: string,
  typed: Readonly<Record<string, readonly DayRange[]>> | undefined,
): Set<string> =>
  new Set(
    expandRanges(typed?.[personId] ?? c.people[personId]?.daysOff ?? [], {
      start: dayToIso(c.start),
      finish: dayToIso(c.end),
    }),
  );

/**
 * Totals per person (FR-001): on each working day from `from` (default: the start of the current sprint, from
 * `today`) to `to`, the sum over the Team Sprint capacities covering it that the person takes part in, with each
 * team's part. The person's days off (`daysOff` typed replaces those read) and the team's days off take that
 * sprint's hours away on that day; a day left with nothing has no entry.
 */
export function totalsOf(input: {
  capacities: readonly EditSprint[];
  from?: Day;
  today?: Day;
  to: Day;
  workingDays?: readonly string[];
  daysOff?: Readonly<Record<string, readonly DayRange[]>>;
}): Record<string, PersonTotals> {
  const from = input.from ?? currentSprintStart(input.capacities, input.today ?? 0);
  const result: Record<string, PersonTotals> = {};
  const days = workingDayList(from, input.to, input.workingDays);
  for (const cap of input.capacities) {
    const teamOff = new Set(expandRanges(cap.teamDaysOff ?? []));
    for (const [personId, entry] of Object.entries(cap.people)) {
      if (!takesPartIn(cap.people, personId)) continue;
      const off = offDays(cap, personId, input.daysOff);
      const totals = (result[personId] ??= { personId, byDay: {} });
      for (const day of days) {
        if (day < cap.start || day > cap.end) continue;
        const iso = dayToIso(day);
        if (off.has(iso) || teamOff.has(iso)) continue;
        const total = (totals.byDay[iso] ??= { hours: {}, parts: {} });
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

// ---- Edit steps and limits (FR-006, FR-007)

/**
 * The step of a drag, a wheel notch or a key is the time unit's (`units.time.step`: 0.5 hours, 0.1 days); it is
 * also the smallest value an activity keeps (FR-007).
 */
const toStep = (v: number, step: number): number => Math.round(v / step) * step;
/** Rounds away the float noise of multiples of 0.1 (0.1 × 3 = 0.30000000000000004). */
const tidy = (v: number): number => Math.round(v * 1000) / 1000;

/**
 * A wheel notch or ↑/↓ (FR-007): the activity changes by `notches` steps and the sprint's total with it; a
 * decrease stops at `step` (Delete or the exact-value card remove an activity). Undefined when nothing
 * changes (a decrease of an activity the sprint lacks, or one already at or below `step`).
 */
export function stepActivity(
  hours: Hours,
  activity: string,
  notches: number,
  step: number,
): Hours | undefined {
  const has = activity in hours;
  if (!has && notches < 0) return undefined;
  const was = hours[activity] ?? 0;
  if (notches < 0 && was <= step) return undefined;
  let next = tidy(toStep(was + notches * step, step));
  if (notches < 0) next = Math.max(next, step);
  if (next === was) return undefined;
  return { ...hours, [activity]: next };
}

/** Delete: the activity leaves the sprint. */
export function removeActivity(hours: Hours, activity: string): Hours | undefined {
  if (!(activity in hours)) return undefined;
  const out = { ...hours };
  delete out[activity];
  return out;
}

/**
 * How many steps a drag of the boundary between `left` and `right` may take (FR-006, FR-009): `wanted` steps
 * (positive: `left` grows, `right` shrinks), cut so that no sprint in `sprints` (the one edited and its repeat
 * targets) leaves either activity below `step`. The sprint's total stays.
 */
export function dragSteps(
  sprints: readonly Hours[],
  left: string,
  right: string,
  wanted: number,
  step: number,
): number {
  let steps = wanted;
  for (const h of sprints) {
    const l = h[left] ?? 0;
    const r = h[right] ?? 0;
    const toward = steps > 0 ? r : l;
    const room = Math.max(0, Math.floor((toward - Math.min(step, toward)) / step + 1e-9));
    steps = steps > 0 ? Math.min(steps, room) : -Math.min(-steps, room);
  }
  return steps;
}

/** Moves `steps` steps from `right` to `left` (negative: the other way); the total is kept. */
export function dragActivities(
  hours: Hours,
  left: string,
  right: string,
  steps: number,
  step: number,
): Hours {
  if (steps === 0) return { ...hours };
  return {
    ...hours,
    [left]: tidy(toStep((hours[left] ?? 0) + steps * step, step)),
    [right]: tidy(toStep((hours[right] ?? 0) - steps * step, step)),
  };
}

// ---- Repeat on the same day (FR-009)

export type SkipReason = "noActivity" | "past" | "readOnly";

/** A team sprint of the person with the hours the screen holds for it. */
export interface RepeatSprint {
  teamId: string;
  sprintId: string;
  start: Day;
  end: Day;
  hours: Hours;
  /** The user cannot write this sprint. */
  readOnly?: boolean;
}

/**
 * The person's other team sprints that cover `day` and take the same step (FR-009): those with every one of
 * `activities` (one for a wheel, two for a drag). Past and read-only ones, and those lacking an activity, are
 * skipped, each with its reason (past first, then read-only).
 */
export function repeatTargets(input: {
  sprints: readonly RepeatSprint[];
  origin: { teamId: string; sprintId: string };
  day: Day;
  today: Day;
  activities: readonly string[];
}): { targets: RepeatSprint[]; skipped: { sprint: RepeatSprint; reason: SkipReason }[] } {
  const targets: RepeatSprint[] = [];
  const skipped: { sprint: RepeatSprint; reason: SkipReason }[] = [];
  for (const s of input.sprints) {
    if (sprintKey(s) === sprintKey(input.origin)) continue;
    if (s.start > input.day || input.day > s.end) continue;
    if (s.end < input.today) skipped.push({ sprint: s, reason: "past" });
    else if (s.readOnly) skipped.push({ sprint: s, reason: "readOnly" });
    else if (input.activities.some((a) => !(a in s.hours)))
      skipped.push({ sprint: s, reason: "noActivity" });
    else targets.push(s);
  }
  return { targets, skipped };
}

// ---- The diff (FR-013)

/** A person as a Team Sprint capacity holds them. */
export interface CapacityPerson {
  activities: Record<string, number>;
  daysOff: DayRange[];
}

/** One person's change in one Team Sprint capacity. */
export interface CapacityDiff {
  teamId: string;
  sprintId: string;
  personId: string;
  old: CapacityPerson;
  new: CapacityPerson;
  leftOut?: LeftOut;
  /** The entry is taken off the page (a leave, FR-018): `new` is empty. Undone, `old` is written back. */
  remove?: true;
}

/**
 * What Apply would change (FR-013): one diff per person and Team Sprint capacity whose values change; the typed
 * hours (the whole list of the person in the sprint) replace the activities, the days off as typed (`daysOff`)
 * or copied from the person's other teams (FR-009, FR-010), from `today` on. A past sprint keeps its hours.
 * A sprint that cannot be written gives one diff per person with `new` = `old` and the reason. Never an empty
 * activity list (API-TEAM-23): 0 h of the unassigned activity then. Unchanged values give no diff.
 */
export function capacityDiff(input: {
  sprints: readonly EditSprint[];
  edits: Pick<SharedEdits, "hours"> & Partial<Pick<SharedEdits, "daysOff">>;
  today: Day;
}): CapacityDiff[] {
  const out: CapacityDiff[] = [];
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
      const past = s.end < input.today;
      const typedHours = past ? undefined : input.edits.hours[personId]?.[sprintKey(s)];
      const activities: Record<string, number> = typedHours
        ? { ...typedHours }
        : joined
          ? {}
          : { ...entry.activities };
      if (Object.keys(activities).length === 0) activities[""] = 0;
      const typed = input.edits.daysOff?.[personId];
      const daysOff = past
        ? entry.daysOff
        : daysOffInSprint({
            sprint: s,
            sprints: input.sprints.filter((x) => !x.leftOut),
            personId,
            today: input.today,
            ...(typed ? { edit: typed } : {}),
          });
      const same =
        Object.keys(activities).length === Object.keys(old.activities).length &&
        Object.entries(activities).every(([a, h]) => old.activities[a] === h) &&
        daysOff === entry.daysOff;
      if (same && !joined) continue;
      out.push({ ...base, new: { activities, daysOff: structuredClone(daysOff) } });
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
 * hours in any team sprint, read or edited (`hoursEdits`). The person's days off (`daysOffEdits` replace the ones
 * read) and the team days off are not holes and do not break a range. Consecutive holes form a range, named by
 * the sprints of the person's teams that cover it.
 */
export function unplannedDays(input: {
  capacities: readonly EditSprint[];
  /** Planner team ids by person. */
  memberTeams: Readonly<Record<string, readonly string[]>>;
  from: Day;
  to: Day;
  hoursEdits?: SharedEdits["hours"];
  daysOffEdits?: Readonly<Record<string, readonly DayRange[]>>;
  workingDays?: readonly string[];
}): UnplannedDays {
  const { from, to } = input;
  const capacities = withEditedHours(input.capacities, input.hoursEdits);
  const days = workingDayList(from, to, input.workingDays);
  const totals = totalsOf({
    capacities,
    from,
    to,
    ...(input.workingDays ? { workingDays: input.workingDays } : {}),
    ...(input.daysOffEdits ? { daysOff: input.daysOffEdits } : {}),
  });
  const byPerson: Record<string, UnplannedRange[]> = {};
  for (const [personId, teams] of Object.entries(input.memberTeams)) {
    const mine = capacities.filter(
      (c) => teams.includes(c.teamId) || takesPartIn(c.people, personId),
    );
    const planned = (iso: string): boolean =>
      Object.values(totals[personId]?.byDay[iso]?.hours ?? {}).some((h) => h > 0);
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
      if (planned(iso)) {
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
