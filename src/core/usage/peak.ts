import { MINUTE_MS, minuteStart, type Costs } from "./totals";

// The highest cost in any 5 whole minutes (037 FR-007), from per-minute totals.

export const PEAK_MINUTES = 5;

/** Highest summed cost over any run of 5 consecutive whole minutes starting at or after `from`; `start` is that run's first minute. */
export function peakCost(
  costs: Costs,
  from = Number.NEGATIVE_INFINITY,
): { cost: number; start: number | undefined } {
  const starts = Object.keys(costs)
    .map(Number)
    .filter((s) => s >= from);
  if (starts.length === 0) return { cost: 0, start: undefined };
  const first = Math.min(...starts);
  const last = Math.max(...starts);
  let best = { cost: 0, start: undefined as number | undefined };
  for (let s = first; s <= last; s += MINUTE_MS) {
    let sum = 0;
    for (let i = 0; i < PEAK_MINUTES; i++) sum += costs[String(s + i * MINUTE_MS)] ?? 0;
    if (sum > best.cost) best = { cost: sum, start: s };
  }
  return best;
}

/** Cost of the current 5 minutes: this minute and the 4 before it. */
export function currentCost(costs: Costs, now: number): number {
  const end = minuteStart(now);
  let sum = 0;
  for (let i = 0; i < PEAK_MINUTES; i++) sum += costs[String(end - i * MINUTE_MS)] ?? 0;
  return sum;
}
