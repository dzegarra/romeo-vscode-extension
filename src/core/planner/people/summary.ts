// One line that says how the Capacity planner counts (047/FR-009). Pure (constitution VI).

import type { CapacityMode, Conversion } from "./settings";

export interface SummaryInput {
  mode: CapacityMode;
  conversion: Conversion;
  activityCapacity: "total" | "perActivity";
}

const num = (n: number): string => String(Math.round(n * 100) / 100);

/** For example "PBI estimates · velocity share (last 3 sprints) · days off counted · activity hours are a guide". */
export function capacitySummary({ mode, conversion, activityCapacity }: SummaryInput): string {
  const parts: string[] = [];
  if (mode === "pbiEstimates") {
    parts.push("PBI estimates");
    parts.push(
      conversion.kind === "ratio"
        ? `fixed ratio (${num(conversion.hoursPerDay)} h = ${num(conversion.unitsPerDay)} ${conversion.unitsPerDay === 1 ? "unit" : "units"} at ${num(conversion.focus * 100)} %)`
        : `velocity share (last ${conversion.sprints} ${conversion.sprints === 1 ? "sprint" : "sprints"})`,
    );
  } else {
    parts.push("Task hours");
  }
  parts.push("days off counted");
  parts.push(
    activityCapacity === "perActivity"
      ? "each activity's hours are its limit"
      : "activity hours are a guide",
  );
  return parts.join(" · ");
}
