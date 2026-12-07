// The meter of one person in one sprint of one team (035/FR-004, FR-015, FR-019): their capacity (in hours, or in
// estimate units by the conversion), the work assigned to them in it, and the meter of the two. One function for the
// People board, the assign dialog's capacity line and the ranking of the pick list. Pure.
import { samePath } from "../../sprints/paths";
import { teamHours, totalHours, workingDaysOf, type Availability } from "./availability";
import { unitsOfHours } from "./conversion";
import { meterOf, type LoadItem, type Meter } from "./load";
import type { CapacityMode, Conversion } from "./settings";

/** What the meter reads of the capacity data (the page's `CapacityData`, structurally). */
export interface MeterData {
  availability: readonly Availability[];
  loads: readonly { team: string; sprint: string; item: LoadItem }[];
  conversion?: Conversion;
  velocity: readonly { team: string; value?: number }[];
  daysOffInMeters?: boolean;
}

export interface PersonMeter {
  meter: Meter;
  /** Their availability in the sprint; none: no hours on record. */
  availability?: Availability;
  /** The capacity in the unit of the mode (`full`: before their days off); none: unknown. */
  capacity?: { value: number; full: number };
  /** The items assigned to them in the sprint. */
  items: LoadItem[];
}

const round1 = (n: number): number => Math.round(n * 10) / 10;
/** The name of a sprint: the last segment of its path (a name stays as it is). */
const nameOf = (path: string): string => path.split("\\").pop() ?? path;
/** The same sprint, by name or path: availability and loads carry paths, the cadence its names. */
export const sameSprint = (a: string, b: string): boolean => samePath(nameOf(a), nameOf(b));

/**
 * The meter of `person` (every key they may be recorded under) in `sprint` of `team`. `mode` is how capacity is
 * counted: task hours, or estimate units (which need a conversion). `sprint.start` and `end` are the days of the
 * sprint; without them the days off do not reduce the capacity.
 */
export function personMeter(
  data: MeterData,
  mode: CapacityMode,
  person: readonly string[],
  team: string,
  sprint: { name: string; start?: number; end?: number },
): PersonMeter {
  const inSprint = (a: Availability): boolean =>
    a.team === team && sameSprint(a.sprint, sprint.name);
  const availability = data.availability.find((a) => inSprint(a) && person.includes(a.person));
  let capacity: PersonMeter["capacity"];
  if (availability) {
    const hours = totalHours(availability);
    let factor = 1;
    if (sprint.start !== undefined && sprint.end !== undefined) {
      const days = { path: sprint.name, start: sprint.start, finish: sprint.end };
      const withOff = workingDaysOf({
        sprint: days,
        teamDaysOff: [],
        daysOff: availability.daysOff,
      });
      const without = workingDaysOf({ sprint: days, teamDaysOff: [], daysOff: [] });
      factor = withOff > 0 ? without / withOff : 1;
    }
    if (mode === "taskHours") {
      capacity = { value: hours, full: round1(hours * factor) };
    } else if (data.conversion) {
      const velocity = data.velocity.find((v) => v.team === team)?.value;
      const units = unitsOfHours(data.conversion, hours, {
        hours: teamHours(data.availability.filter(inSprint)),
        ...(velocity === undefined ? {} : { velocity }),
      });
      if (units !== undefined) capacity = { value: round1(units), full: round1(units * factor) };
    }
  }
  const items = data.loads
    .filter(
      (l) =>
        l.team === team &&
        sameSprint(l.sprint, sprint.name) &&
        l.item.assignee !== undefined &&
        person.includes(l.item.assignee),
    )
    .map((l) => l.item);
  const meter = meterOf(
    items,
    data.daysOffInMeters || capacity === undefined ? capacity?.value : capacity.full,
    mode === "taskHours" ? "h" : "",
  );
  return {
    meter,
    ...(availability ? { availability } : {}),
    ...(capacity ? { capacity } : {}),
    items,
  };
}
