// Hours to estimate units (035/FR-009), PBI estimates only. Pure.
import type { Conversion } from "./settings";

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
