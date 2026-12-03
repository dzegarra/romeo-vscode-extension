import { cx } from "../cx.ts";
import s from "./CoverageBadge.module.css";

export type CoverageLevel = "excellent" | "good" | "fair" | "low" | "unknown";

/** Below 60 low (red), below 80 fair (amber), below 95 good (green), from 95 excellent. */
export function coverageLevel(percent: number | undefined): CoverageLevel {
  if (percent === undefined || !Number.isFinite(percent)) return "unknown";
  if (percent < 60) return "low";
  if (percent < 80) return "fair";
  return percent < 95 ? "good" : "excellent";
}

export interface CoverageBadgeProps {
  /** Lines covered, 0 to 100; absent: not known, drawn as a dash. */
  percent?: number;
  /** Its colour; by default read from the percent. */
  level?: CoverageLevel;
  tip?: string;
  /** "Coverage" before the figure. */
  labelled?: boolean;
  /** The percent in bold. */
  strong?: boolean;
}

/** Rounded down: 94.8% is not "95%", which would be a level above the one it has. */
export const percentText = (percent: number): string => `${Math.floor(percent)}%`;

/** Lines covered by a CI run, "65%": in the colour of its level (no change since another run). */
export function CoverageBadge({
  percent,
  level = coverageLevel(percent),
  tip,
  labelled = false,
  strong = false,
}: CoverageBadgeProps) {
  return (
    <span className={s.coverage} title={tip} data-level={level}>
      {labelled ? <span className={s.label}>Coverage</span> : null}
      <span className={cx(s.percent, s[level], strong && s.strong)}>
        {percent === undefined ? "–" : percentText(percent)}
      </span>
    </span>
  );
}
