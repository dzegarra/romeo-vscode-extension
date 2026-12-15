// Shared capacity, days off (045/FR-009, FR-010): a person's days off merged across their teams' Team Sprint
// capacities, the one-team warnings, a typed range cut per team sprint and the parts beyond a team's last sprint.
// Pure. Ranges are whole days, end inclusive (API-TEAM-19); nothing here knows a process.
import { dayToIso, parseDay, type Day } from "../dates";
import { expandRanges, type DayRange } from "../../team/daysOff";
import { takesPartIn } from "./participation";
import type { TeamSprintRead } from "./memberEdits";

type Sprint = Pick<TeamSprintRead, "teamId" | "sprintId" | "start" | "end" | "people">;

const key = (s: Pick<Sprint, "teamId" | "sprintId">): string => `${s.teamId}/${s.sprintId}`;
const range = (a: Day, b: Day): DayRange => ({ start: dayToIso(a), end: dayToIso(b) });
const toDays = (ranges: readonly DayRange[]): Day[] =>
  expandRanges(ranges).map((iso) => parseDay(iso)!);
const window = (s: Sprint) => ({ start: dayToIso(s.start), finish: dayToIso(s.end) });

/** Sorted days into ranges of consecutive days. */
export function mergeDays(days: Iterable<Day>): DayRange[] {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  const out: DayRange[] = [];
  let from: Day | undefined;
  let prev = 0;
  for (const d of sorted) {
    if (from === undefined) from = d;
    else if (d !== prev + 1) {
      out.push(range(from, prev));
      from = d;
    }
    prev = d;
  }
  if (from !== undefined) out.push(range(from, prev));
  return out;
}

/** A person's days off in a sprint, cut to its dates. */
const daysIn = (s: Sprint, personId: string): Day[] =>
  expandRanges(s.people[personId]?.daysOff ?? [], window(s)).map((iso) => parseDay(iso)!);

/** The sprints a person takes part in. */
const theirs = (sprints: readonly Sprint[], personId: string): Sprint[] =>
  sprints.filter((s) => takesPartIn(s.people, personId));

/** A person's days off across their teams' sprints (each cut to its sprint), merged into ranges (FR-009). */
export function mergedDaysOff(sprints: readonly Sprint[], personId: string): DayRange[] {
  return mergeDays(theirs(sprints, personId).flatMap((s) => daysIn(s, personId)));
}

/** A day (or run of days) off in some of a person's teams' sprints that cover it, and not in the others. */
export interface OneTeamWarning extends DayRange {
  onlyIn: string[];
  missingIn: string[];
}

export function oneTeamWarnings(sprints: readonly Sprint[], personId: string): OneTeamWarning[] {
  const mine = theirs(sprints, personId);
  const off = new Map(mine.map((s) => [key(s), new Set(daysIn(s, personId))]));
  const days = [...new Set(mine.flatMap((s) => daysIn(s, personId)))].sort((a, b) => a - b);
  const out: (OneTeamWarning & { last: Day })[] = [];
  for (const d of days) {
    const covering = mine.filter((s) => s.start <= d && d <= s.end);
    const onlyIn = covering.filter((s) => off.get(key(s))?.has(d)).map((s) => s.teamId);
    const missingIn = covering.filter((s) => !off.get(key(s))?.has(d)).map((s) => s.teamId);
    if (onlyIn.length === 0 || missingIn.length === 0) continue;
    const prev = out[out.length - 1];
    if (
      prev &&
      prev.last === d - 1 &&
      prev.onlyIn.join() === onlyIn.join() &&
      prev.missingIn.join() === missingIn.join()
    ) {
      prev.end = dayToIso(d);
      prev.last = d;
    } else out.push({ ...range(d, d), onlyIn, missingIn, last: d });
  }
  return out.map(({ last: _last, ...w }) => w);
}

/** A range cut into the part of each team sprint it crosses (FR-010) and what lies after a team's last sprint. */
export interface CutRange {
  parts: { teamId: string; sprintId: string; range: DayRange }[];
  beyond: { teamId: string; range: DayRange }[];
}

export function cutRange(r: DayRange, sprints: readonly Sprint[], personId: string): CutRange {
  const a = parseDay(r.start);
  const b = parseDay(r.end);
  const out: CutRange = { parts: [], beyond: [] };
  if (a === undefined || b === undefined || b < a) return out;
  const mine = theirs(sprints, personId);
  for (const teamId of new Set(mine.map((s) => s.teamId))) {
    for (const s of mine.filter((m) => m.teamId === teamId)) {
      const from = Math.max(a, s.start);
      const to = Math.min(b, s.end);
      if (from <= to) out.parts.push({ teamId, sprintId: s.sprintId, range: range(from, to) });
    }
    const last = Math.max(...sprints.filter((s) => s.teamId === teamId).map((s) => s.end));
    if (b > last) out.beyond.push({ teamId, range: range(Math.max(a, last + 1), b) });
  }
  return out;
}

/** The parts of the typed ranges beyond a team's last sprint, per person: not written, named. */
export function daysOffBeyond(
  sprints: readonly Sprint[],
  edits: Readonly<Record<string, readonly DayRange[]>>,
): { personId: string; teamId: string; range: DayRange }[] {
  return Object.entries(edits).flatMap(([personId, ranges]) =>
    mergeDays(toDays(ranges)).flatMap((r) =>
      cutRange(r, sprints, personId).beyond.map((x) => ({ personId, ...x })),
    ),
  );
}

/**
 * A person's days off in one sprint after Apply: the typed list when there is one, else the days off of their
 * other teams' sprints copied (FR-009), cut to this sprint. Unchanged days keep the ranges as read.
 */
export function daysOffInSprint(input: {
  sprint: Sprint;
  sprints: readonly Sprint[];
  personId: string;
  edit?: readonly DayRange[];
  /** Days before it are left as read: only today on is copied, typed or removed. */
  today?: Day;
  /** Ranges of Copy to the other teams (045/FR-011): added whole, the days before `today` too. */
  copy?: readonly DayRange[];
}): DayRange[] {
  const { sprint, personId } = input;
  const old = sprint.people[personId]?.daysOff ?? [];
  const copied = new Set(toDays(input.copy ?? []));
  const wanted = new Set([
    ...(input.edit
      ? toDays(input.edit)
      : input.copy
        ? toDays(old)
        : theirs(input.sprints, personId).flatMap((s) => daysIn(s, personId))),
    ...copied,
  ]);
  const from = Math.max(sprint.start, input.today ?? sprint.start);
  const inside = (d: Day): boolean =>
    (from <= d || (copied.has(d) && sprint.start <= d)) && d <= sprint.end;
  const oldDays = toDays(old);
  const oldInside = new Set(oldDays.filter(inside));
  const next = new Set([...wanted].filter(inside));
  if (oldInside.size === next.size && [...next].every((d) => oldInside.has(d))) return old;
  return mergeDays([...next, ...oldDays.filter((d) => !inside(d))]);
}
