// The meter of one person in one sprint of one team (035/FR-004, FR-015, FR-019): their capacity (in hours, or in
// estimate units by the conversion), the work assigned to them in it, and the meter of the two. One function for the
// People board, the assign dialog's capacity line and the ranking of the pick list. Pure.
import { samePath } from "../../sprints/paths";
import { teamHours, totalHours, type Availability } from "./availability";
import { capacityBreakdown } from "./breakdown";
import { unitsOfHours } from "./conversion";
import { meterOf, type LoadItem, type Meter } from "./load";
import type { CapacityMode, Conversion } from "./settings";

/** What the meter reads of the capacity data (the page's `CapacityData`, structurally). */
export interface MeterData {
  availability: readonly Availability[];
  loads: readonly { team: string; sprint: string; item: LoadItem }[];
  conversion?: Conversion;
  velocity: readonly { team: string; value?: number }[];
}

export interface PersonMeter {
  meter: Meter;
  /** Their availability in the sprint; none: no hours on record. */
  availability?: Availability;
  /** The capacity in the unit of the mode (`full`: before their own days off; the hatched part is `full - value`); none: unknown. */
  capacity?: { value: number; full: number };
  /** The items assigned to them in the sprint. */
  items: LoadItem[];
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * The meter of `person` (every key they may be recorded under) in `sprint` of `team`. `mode` is how capacity is
 * counted: task hours, or estimate units (which need a conversion). `sprint.start` and `end` are the days of the
 * sprint. The days off always come out of the capacity.
 */
export function personMeter(
  data: MeterData,
  mode: CapacityMode,
  person: readonly string[],
  team: string,
  sprint: { path: string; start?: number; end?: number },
): PersonMeter {
  const inSprint = (a: Availability): boolean => a.team === team && samePath(a.sprint, sprint.path);
  const availability = data.availability.find((a) => inSprint(a) && person.includes(a.person));
  let capacity: PersonMeter["capacity"];
  if (availability) {
    // One source of numbers (047): the hours, and the hours before the person's own days off, come from the breakdown.
    const b = capacityBreakdown(data, mode, person, team, sprint);
    const hours = b.total ?? totalHours(availability);
    const fullHours = b.full ?? hours;
    if (mode === "taskHours") {
      capacity = { value: hours, full: round1(fullHours) };
    } else if (data.conversion) {
      const velocity = data.velocity.find((v) => v.team === team)?.value;
      const units = unitsOfHours(data.conversion, hours, {
        hours: teamHours(data.availability.filter(inSprint)),
        ...(velocity === undefined ? {} : { velocity }),
      });
      if (units !== undefined) {
        const factor = hours > 0 ? fullHours / hours : 1;
        capacity = { value: round1(units), full: round1(units * factor) };
      }
    }
  }
  const items = data.loads
    .filter(
      (l) =>
        l.team === team &&
        samePath(l.sprint, sprint.path) &&
        l.item.assignee !== undefined &&
        person.includes(l.item.assignee),
    )
    .map((l) => l.item);
  const meter = meterOf(items, capacity?.value, mode === "taskHours" ? "h" : "");
  return {
    meter,
    ...(availability ? { availability } : {}),
    ...(capacity ? { capacity } : {}),
    items,
  };
}
