// Who could take a PBI (035/FR-010, FR-019; OLD plannerCandidates.ts). Free room per person and sprint, the ranking
// (activity match first, then its team, then the most free room, then name) and the preview of the load after the
// drop. One unit throughout (FR-004). Pure; no activity or state name here (constitution I).
import type { Availability } from "./availability";
import { meterOf, type LoadItem, type Meter } from "./load";

export interface Candidate {
  person: string;
  team: string;
  /** The person has capacity in the item's activity that sprint (true for everyone when the item has no activity). */
  activityMatch: boolean;
  /** Free room in the sprint; none: no capacity there (ranks last in its group). */
  free?: number;
  /** The estimate the drop would add ("+3"); none: the item has no estimate. */
  preview?: number;
  /** The meter after the drop would be over its capacity. */
  over?: boolean;
}

/** A person of a planner team, in the sprint of the item. */
export interface CandidatePerson {
  person: string;
  team: string;
  /** The activities the person has hours for in the sprint ({@link activitiesOf}). */
  activities: readonly string[];
  /** The person's capacity in the sprint, in the planner's one unit; none: no capacity. */
  capacity?: number;
  /** Their items in the sprint (the load). */
  items: readonly LoadItem[];
}

const round1 = (value: number): number => Math.round(value * 10) / 10;

/** The activities a person has hours for in one sprint (an unnamed activity is not an activity). */
export const activitiesOf = (a: Pick<Availability, "hours">): string[] =>
  Object.entries(a.hours)
    .filter(([name, hours]) => name !== "" && hours > 0)
    .map(([name]) => name);

/** The total load of a meter: done, in progress and not started. */
export const totalLoad = (meter: Meter): number =>
  round1(meter.done + meter.inProgress + meter.notStarted);

/** Free room (FR-010): max(0, capacity - total load); none when the meter has no capacity. */
export function freeRoom(meter: Meter): number | undefined {
  return meter.capacity === undefined
    ? undefined
    : round1(Math.max(0, meter.capacity - totalLoad(meter)));
}

/** The meter if `estimate` more not-started work were added (the preview on a row); the same meter without one. */
export function meterAfter(meter: Meter, estimate: number | undefined): Meter {
  if (estimate === undefined) return meter;
  const notStarted = round1(meter.notStarted + estimate);
  return {
    ...meter,
    notStarted,
    over:
      meter.capacity !== undefined &&
      round1(meter.done + meter.inProgress + notStarted) > meter.capacity,
  };
}

/** The candidate of one person for an item of `activity` with `estimate`. */
export function candidateOf(
  person: CandidatePerson,
  item: { activity?: string; estimate?: number },
): Candidate {
  const meter = meterOf(person.items, person.capacity, "");
  const free = freeRoom(meter);
  return {
    person: person.person,
    team: person.team,
    activityMatch: item.activity === undefined || person.activities.includes(item.activity),
    ...(free === undefined ? {} : { free }),
    ...(item.estimate === undefined
      ? {}
      : { preview: item.estimate, over: meterAfter(meter, item.estimate).over }),
  };
}

/**
 * The ranking (FR-019), the input unchanged: those who can do the activity first; in each group the item's team (none:
 * it does not matter), then the most free room (no capacity last), then name.
 */
export function rankCandidates(
  candidates: readonly Candidate[],
  options: { team?: string } = {},
): Candidate[] {
  const inTeam = (c: Candidate): number =>
    Number(options.team !== undefined && c.team === options.team);
  return [...candidates].sort(
    (a, b) =>
      Number(b.activityMatch) - Number(a.activityMatch) ||
      inTeam(b) - inTeam(a) ||
      (b.free ?? -1) - (a.free ?? -1) ||
      a.person.localeCompare(b.person) ||
      a.team.localeCompare(b.team),
  );
}

/** Who could take the item, ranked: the candidates of every person row, by activity, team, room and name. */
export function candidatesFor(
  people: readonly CandidatePerson[],
  item: { team: string; activity?: string; estimate?: number },
): Candidate[] {
  return rankCandidates(
    people.map((p) => candidateOf(p, item)),
    { team: item.team },
  );
}
