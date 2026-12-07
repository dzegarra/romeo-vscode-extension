// Who could take a PBI (035/FR-010, FR-019; OLD plannerCandidates.ts). Free room per person and sprint, the ranking
// (skill match first, then its team, then the most free room, then name) and the preview of the load after the
// drop. One unit throughout (FR-004). Pure; no activity or state name here (constitution I).
import type { Availability } from "./availability";
import { meterOf, type LoadItem, type Meter } from "./load";

export interface Candidate {
  person: string;
  team: string;
  /** The person has capacity in the item's skill that sprint (true for everyone when the item has no skill). */
  skillMatch: boolean;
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
  skills: readonly string[];
  /** The person's capacity in the sprint, in the planner's one unit; none: no capacity. */
  capacity?: number;
  /** Their items in the sprint (the load). */
  items: readonly LoadItem[];
}

const round1 = (value: number): number => Math.round(value * 10) / 10;

/** The activities a person has hours for in one sprint (an unnamed activity is not a skill). */
export const activitiesOf = (a: Pick<Availability, "hours">): string[] =>
  Object.entries(a.hours)
    .filter(([name, hours]) => name !== "" && hours > 0)
    .map(([name]) => name);

/** The open load of a meter: in progress plus not started. */
export const openLoad = (meter: Meter): number => round1(meter.inProgress + meter.notStarted);

/** Free room (FR-010): max(0, capacity - open load); none when the meter has no capacity. */
export function freeRoom(meter: Meter): number | undefined {
  return meter.capacity === undefined
    ? undefined
    : round1(Math.max(0, meter.capacity - openLoad(meter)));
}

/** The meter if `estimate` more not-started work were added (the preview on a row); the same meter without one. */
export function meterAfter(meter: Meter, estimate: number | undefined): Meter {
  if (estimate === undefined) return meter;
  const notStarted = round1(meter.notStarted + estimate);
  return {
    ...meter,
    notStarted,
    over: meter.capacity !== undefined && round1(meter.inProgress + notStarted) > meter.capacity,
  };
}

/** The candidate of one person for an item of `skill` with `estimate`. */
export function candidateOf(
  person: CandidatePerson,
  item: { skill?: string; estimate?: number },
): Candidate {
  const meter = meterOf(person.items, person.capacity, "");
  const free = freeRoom(meter);
  return {
    person: person.person,
    team: person.team,
    skillMatch: item.skill === undefined || person.skills.includes(item.skill),
    ...(free === undefined ? {} : { free }),
    ...(item.estimate === undefined
      ? {}
      : { preview: item.estimate, over: meterAfter(meter, item.estimate).over }),
  };
}

/**
 * The ranking (FR-019), the input unchanged: those who can do the skill first; in each group the item's team (none:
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
      Number(b.skillMatch) - Number(a.skillMatch) ||
      inTeam(b) - inTeam(a) ||
      (b.free ?? -1) - (a.free ?? -1) ||
      a.person.localeCompare(b.person) ||
      a.team.localeCompare(b.team),
  );
}

/** Who could take the item, ranked: the candidates of every person row, by skill, team, room and name. */
export function candidatesFor(
  people: readonly CandidatePerson[],
  item: { team: string; skill?: string; estimate?: number },
): Candidate[] {
  return rankCandidates(
    people.map((p) => candidateOf(p, item)),
    { team: item.team },
  );
}
