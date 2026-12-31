// The user's calendar against their days off in Azure DevOps (061/FR-007, FR-009, FR-010). Pure. Calendar, ignored
// and written days are YYYY-MM-DD; the capacities, sprints and team days off are the ones of the planner's
// `sharedData`, which fits this input as it is.
import { parseDay, type Day } from "../planner/dates";
import { expandRanges, type DayRange } from "../team/daysOff";
import { workingDayList, type TeamSprintRead } from "../planner/people/memberEdits";
import { takesPartIn } from "../planner/people/participation";
import { mergeDays, mergedDaysOff } from "../planner/people/sharedDaysOff";
import { touchedSprints } from "../planner/people/sharedWrite";

export interface CalendarDifference {
  kind: "toAdd" | "onlyInAzureDevOps";
  start: string;
  end: string;
  /** The days to write: the range without its weekends. */
  days: string[];
  /** Where Add writes. */
  sprints: { teamId: string; sprintId: string }[];
}

export interface CalendarCompareInput {
  /** The signed-in user's person key, as in the capacities. */
  me: string;
  days: readonly string[];
  ignored: readonly string[];
  /** Epoch ms of the last read that worked. */
  readAt: number;
  /** The last try did not work. */
  failed: boolean;
  /** Epoch ms. */
  now: number;
  today: Day;
  /** The Team Sprint capacities as held; one that could not be read has no people, so it is left out. */
  capacities: readonly TeamSprintRead[];
  sprints: readonly {
    teamId: string;
    sprintId: string;
    workingDays?: readonly string[];
    afterRelease?: boolean;
  }[];
  teamDaysOff: readonly { teamId: string; sprintId: string; days: readonly DayRange[] }[];
}

const DAY_MS = 86_400_000;
/** How old the last read may be for days to add, and for "Only in Azure DevOps" (FR-010). */
const TO_ADD_MS = 7 * DAY_MS;
const ONLY_IN_MS = DAY_MS;

/** The runs of consecutive days, one range each: what Add writes, so that weekends are not written. */
export function dayRuns(days: readonly string[]): DayRange[] {
  return mergeDays(days.flatMap((iso) => parseDay(iso) ?? []));
}

/**
 * The differences of the user's days off over the release's team sprints they take part in, from today on: the
 * days to add first, then those only in Azure DevOps, each in date order. Ignored days are in neither.
 */
export function calendarDifferences(input: CalendarCompareInput): CalendarDifference[] {
  const { me, today } = input;
  const age = input.now - input.readAt;
  if (age > TO_ADD_MS) return [];

  const same = (a: { teamId: string; sprintId: string }, b: { teamId: string; sprintId: string }) =>
    a.teamId === b.teamId && a.sprintId === b.sprintId;
  const mine = input.capacities.flatMap((c) => {
    const info = input.sprints.find((s) => same(s, c));
    if (info?.afterRelease || !takesPartIn(c.people, me)) return [];
    const teamOff = input.teamDaysOff.filter((t) => same(t, c)).flatMap((t) => t.days);
    return [{ ...c, workingDays: info?.workingDays, teamOff: new Set(expandRanges(teamOff)) }];
  });
  if (mine.length === 0) return [];

  const worksOn = (day: Day, names: readonly string[] | undefined): boolean =>
    workingDayList(day, day, names).length > 0;
  const weekend = (day: Day): boolean => !mine.some((s) => worksOn(day, s.workingDays));
  const skipped = new Set(input.ignored);
  /** From today on, not ignored, and a working day that is no team day off in one of the sprints. */
  const counts = (iso: string): boolean => {
    const day = parseDay(iso);
    if (day === undefined || day < today || skipped.has(iso)) return false;
    return mine.some(
      (s) => s.start <= day && day <= s.end && worksOn(day, s.workingDays) && !s.teamOff.has(iso),
    );
  };

  /** Consecutive days make one range; only a weekend between two of them does not split it. */
  const ranges = (days: readonly string[]): { start: string; end: string; days: string[] }[] => {
    const out: { start: string; end: string; days: string[] }[] = [];
    let last: Day | undefined;
    for (const iso of [...new Set(days)].sort()) {
      const day = parseDay(iso)!;
      let joins = last !== undefined;
      for (let d = (last ?? day) + 1; joins && d < day; d++) joins = weekend(d);
      const range = out[out.length - 1];
      if (joins && range) {
        range.end = iso;
        range.days.push(iso);
      } else out.push({ start: iso, end: iso, days: [iso] });
      last = day;
    }
    return out;
  };

  const off = new Set(expandRanges(mergedDaysOff(mine, me)));
  const toAdd = ranges(input.days.filter((d) => !off.has(d) && counts(d))).map(
    (r): CalendarDifference => ({
      kind: "toAdd",
      ...r,
      // What the write itself would touch, so the confirmation is true.
      sprints: touchedSprints(
        { hours: {}, daysOff: {}, copyDaysOff: { [me]: dayRuns(r.days) }, join: [], leave: [] },
        mine,
        {},
      ).map(({ teamId, sprintId }) => ({ teamId, sprintId })),
    }),
  );

  if (input.failed || age > ONLY_IN_MS) return toAdd;
  const calendar = new Set(input.days);
  const onlyIn = ranges([...off].filter((d) => !calendar.has(d) && counts(d))).map(
    (r): CalendarDifference => ({ kind: "onlyInAzureDevOps", ...r, sprints: [] }),
  );
  return [...toAdd, ...onlyIn];
}
