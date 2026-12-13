// Hours to estimate units (035/FR-009), PBI estimates only. Pure.
import type { Conversion } from "./settings";

/** The conversion as read: with days, the Fixed ratio has one "hour" per day (048/FR-003); the stored value is untouched. */
export function inTimeUnit(
  conversion: Conversion,
  timeUnit: "hours" | "days" | undefined,
): Conversion {
  return conversion.kind === "ratio" && timeUnit === "days"
    ? { ...conversion, hoursPerDay: 1 }
    : conversion;
}

/** The average of the estimate totals of the team's last `sprints` past sprints (oldest first); none: undefined. */
export function velocityOf(totals: readonly number[], sprints: number): number | undefined {
  const last = totals.slice(-Math.max(1, Math.floor(sprints)));
  return last.length ? last.reduce((s, t) => s + t, 0) / last.length : undefined;
}

/**
 * Estimate units a person's hours are worth. Velocity share: the team's velocity × their hours ÷ the team's hours
 * in that sprint (no velocity or no team hours: undefined, no capacity). Fixed ratio: units per ideal day × focus
 * factor × their hours ÷ hours in an ideal day.
 */
export function unitsOfHours(
  conversion: Conversion,
  hours: number,
  team: { hours: number; velocity?: number },
): number | undefined {
  if (conversion.kind === "ratio") {
    return (conversion.unitsPerDay * conversion.focus * hours) / conversion.hoursPerDay;
  }
  if (team.velocity === undefined || !(team.hours > 0)) return undefined;
  return (team.velocity * hours) / team.hours;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

export interface RatioSteps {
  hours: number;
  /** hours ÷ hours in a working day (not rounded). */
  days: number;
  /** days × units per full day × the share of the day on planned work (not rounded). */
  units: number;
  /** `units` rounded once, to one decimal: the only rounding (FR-005). */
  unitsRounded: number;
}

/** The steps of the Fixed ratio conversion; `units` equals `unitsOfHours` for the same input. */
export function ratioSteps(
  hours: number,
  conversion: Extract<Conversion, { kind: "ratio" }>,
): RatioSteps {
  const days = hours / conversion.hoursPerDay;
  const units = days * conversion.unitsPerDay * conversion.focus;
  return { hours, days, units, unitsRounded: round1(units) };
}

export interface VelocitySteps {
  hours: number;
  teamHours: number;
  velocity: number;
  /** velocity × hours ÷ team hours (not rounded). */
  units: number;
  /** `units` rounded once, to one decimal. */
  unitsRounded: number;
}

/** The steps of the velocity share; undefined without velocity or team hours (as `unitsOfHours`). */
export function velocitySteps(
  hours: number,
  team: { hours: number; velocity?: number },
): VelocitySteps | undefined {
  if (team.velocity === undefined || !(team.hours > 0)) return undefined;
  const units = (team.velocity * hours) / team.hours;
  return {
    hours,
    teamHours: team.hours,
    velocity: team.velocity,
    units,
    unitsRounded: round1(units),
  };
}
