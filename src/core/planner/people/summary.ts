// One line that says how the Capacity planner counts (047/FR-009). Pure (constitution VI).

import type { CapacityMode, Conversion } from "./settings";
import { unitsOf, type CapacityUnits } from "./units";

export interface SummaryInput {
  mode: CapacityMode;
  conversion: Conversion;
  activityCapacity: "total" | "perActivity";
  /** The project's units (048); none: hours and the default estimate unit. */
  units?: CapacityUnits;
}

const num = (n: number): string => String(Math.round(n * 100) / 100);

/** For example "PBI estimates · velocity share (last 3 sprints) · days off counted · activity hours are a guide". */
export function capacitySummary({
  mode,
  conversion,
  activityCapacity,
  units = unitsOf(undefined),
}: SummaryInput): string {
  const parts: string[] = [];
  if (mode === "pbiEstimates") {
    parts.push("PBI estimates");
    parts.push(
      conversion.kind === "ratio"
        ? `fixed ratio (${num(conversion.hoursPerDay)} ${units.time.short} = ${num(conversion.unitsPerDay)} ${units.estimate.short} at ${num(conversion.focus * 100)} %)`
        : `velocity share (last ${conversion.sprints} ${conversion.sprints === 1 ? "sprint" : "sprints"})`,
    );
  } else {
    parts.push("Task hours");
  }
  parts.push("days off counted");
  parts.push(
    activityCapacity === "perActivity"
      ? `each activity's ${units.time.long} are its limit`
      : `activity ${units.time.long} are a guide`,
  );
  return parts.join(" · ");
}
