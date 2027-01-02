// A pool's free room in one sprint of one team (035/FR-010), and the estimate units an activity's hours are worth
// there. One function each for the Capacity planner's board and the Suggestions' load book (043). Pure.
import type { Availability } from "./availability";
import { teamHours } from "./availability";
import { unitsOfHours } from "./conversion";
import { meterOf, type LoadItem, type Meter } from "./load";
import type { Conversion } from "./settings";

const round1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * Hours of people of a team sprint in estimate units; undefined without a conversion (or, by velocity, without
 * a velocity or team hours). `availability` is everyone's in that team sprint.
 */
export function unitsInSprint(
  conversion: Conversion | undefined,
  hours: number,
  availability: readonly Availability[],
  velocity: number | undefined,
): number | undefined {
  if (!conversion) return undefined;
  const units = unitsOfHours(conversion, hours, {
    hours: teamHours(availability),
    ...(velocity === undefined ? {} : { velocity }),
  });
  return units === undefined ? undefined : round1(units);
}

export interface PoolRoomInput {
  /** Everyone's availability in the team sprint. */
  availability: readonly Availability[];
  activity: string;
  /** `romeo-azdo.planner.activityCapacity` is `perActivity` (045/FR-022). */
  perActivity: boolean;
  conversion?: Conversion;
  velocity?: number;
  /** A person's whole meter in the team sprint (`total`). */
  meterOfPerson: (person: string) => Meter;
  /** The activity's items in the team sprint, assigned or not (`perActivity`). */
  items: () => readonly LoadItem[];
}

/**
 * The free room of an activity: each person with hours in it once. `total`: their whole capacity less all their
 * load, done included. `perActivity`: the units of their hours in the activity less their items of it.
 */
export function poolFreeRoom(input: PoolRoomInput): number {
  const { availability, activity, perActivity } = input;
  const seen = new Set<string>();
  let room = 0;
  for (const a of availability) {
    if ((a.hours[activity] ?? 0) <= 0 || seen.has(a.person)) continue;
    seen.add(a.person);
    let capacity: number;
    let meter: Meter;
    if (perActivity) {
      capacity =
        unitsInSprint(input.conversion, a.hours[activity] ?? 0, availability, input.velocity) ?? 0;
      meter = meterOf(
        input.items().filter((i) => i.assignee === a.person),
        undefined,
        "",
      );
    } else {
      meter = input.meterOfPerson(a.person);
      capacity = meter.capacity ?? 0;
    }
    room += Math.max(0, capacity - meter.done - meter.inProgress - meter.notStarted);
  }
  return round1(room);
}
