// The units of a project's capacity (048): the time unit, the estimate unit and the daily target. Pure (constitution I).

import type { ProjectCapacity, EstimateUnit } from "./settings";

export interface CapacityUnits {
  time: { short: "h" | "d"; long: "hours" | "days"; step: 0.5 | 0.1 };
  estimate: { short: string; plural: string };
  dailyTarget: number;
}

/** "point" in any case in the last segment of the reference name: points; else units. */
export function defaultEstimateUnit(fieldName?: string): Required<EstimateUnit> {
  const last = (fieldName ?? "").split(".").pop() ?? "";
  return /point/i.test(last)
    ? { plural: "points", short: "pts" }
    : { plural: "units", short: "units" };
}

export function unitsOf(
  settings: ProjectCapacity | undefined,
  estimateFieldName?: string,
): CapacityUnits {
  const days = settings?.timeUnit === "days";
  const unit = settings?.estimateUnit ?? defaultEstimateUnit(estimateFieldName);
  return {
    time: days ? { short: "d", long: "days", step: 0.1 } : { short: "h", long: "hours", step: 0.5 },
    estimate: { short: unit.short || unit.plural, plural: unit.plural },
    dailyTarget: settings?.dailyTarget ?? (days ? 1 : 8),
  };
}
