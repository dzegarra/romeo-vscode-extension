/** The user's coverage thresholds (`romeo-azdo.coverage.*`, percent); each one absent: not set. */
export interface CoverageThresholds {
  minimum?: number;
  target?: number;
  excellent?: number;
}

export type CoverageLevel = "excellent" | "good" | "fair" | "low" | "neutral" | "unknown";

/**
 * 021 FR-007: from `excellent` excellent; below `minimum` low; with a `target`, below it fair and from it good;
 * else neutral (no thresholds: no colour). An unknown percent is unknown.
 */
export function coverageLevel(
  pct: number | undefined,
  thresholds: CoverageThresholds,
): CoverageLevel {
  if (pct === undefined || !Number.isFinite(pct)) return "unknown";
  const { minimum, target, excellent } = thresholds;
  if (excellent !== undefined && pct >= excellent) return "excellent";
  if (minimum !== undefined && pct < minimum) return "low";
  if (target !== undefined) return pct < target ? "fair" : "good";
  return "neutral";
}
