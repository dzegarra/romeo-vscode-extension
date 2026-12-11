// The "Shared split out of date" marker (045/FR-014): how many shared people's Team Sprint capacities differ from
// what Apply would write now. Computed from the reads already held (no request). Pure.
import type { Day } from "../dates";
import { takesPartIn } from "./participation";
import {
  capacityDiff,
  periodsOf,
  totalsOf,
  withProposals,
  workingDayList,
  type CapacityPerson,
  type SplitSprint,
} from "./sharedSplit";

/** A difference of more than this many hours per day counts (FR-014). */
export const OUT_OF_DATE_HOURS = 0.1;

const rangeKey = (r: { start: string; end: string }): string => `${r.start}..${r.end}`;

/** Whether Apply would change `old` into `next` by more than the threshold, or change its days off. */
function differs(old: CapacityPerson, next: CapacityPerson): boolean {
  const names = new Set([...Object.keys(old.activities), ...Object.keys(next.activities)]);
  for (const n of names)
    if (Math.abs((old.activities[n] ?? 0) - (next.activities[n] ?? 0)) > OUT_OF_DATE_HOURS + 1e-9)
      return true;
  const a = old.daysOff.map(rangeKey).sort();
  const b = next.daysOff.map(rangeKey).sort();
  return a.length !== b.length || a.some((v, i) => v !== b[i]);
}

/**
 * The shared people (members of the capacity of two or more teams) whose capacities Apply would change by more
 * than 0.1 h per day, or whose day off is in some of their teams only. `off`: capacity is Off, no marker (II).
 */
export function sharedOutOfDate(input: {
  sprints: readonly SplitSprint[];
  today: Day;
  off?: boolean;
}): number {
  if (input.off) return 0;
  const sprints = input.sprints.filter((s) => !s.leftOut);
  if (sprints.length === 0) return 0;
  const to = Math.max(...sprints.map((s) => s.end), input.today) as Day;
  const teamsOf = new Map<string, Set<string>>();
  for (const s of sprints)
    for (const personId of Object.keys(s.people))
      if (takesPartIn(s.people, personId))
        teamsOf.set(personId, (teamsOf.get(personId) ?? new Set()).add(s.teamId));
  const shared = [...teamsOf].filter(([, teams]) => teams.size > 1).map(([id]) => id);
  if (shared.length === 0) return 0;
  const periods: Record<string, ReturnType<typeof periodsOf>> = {};
  for (const personId of shared) {
    const totals = totalsOf({ capacities: sprints, from: input.today, to })[personId];
    const days = workingDayList(input.today, to, sprints[0]?.workingDays);
    periods[personId] = periodsOf(withProposals({ totals, personId, from: input.today, to }), days);
  }
  const diffs = capacityDiff({ sprints, periods, today: input.today, to }).filter(
    (d) => !d.leftOut && shared.includes(d.personId),
  );
  return new Set(diffs.filter((d) => differs(d.old, d.new)).map((d) => d.personId)).size;
}
