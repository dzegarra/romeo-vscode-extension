import type { CoverageLevel } from "../../../core/cards/coverage.ts";
import { Badge, type BadgeTone } from "../Badge/Badge.tsx";
import { cn } from "../../lib/cn.ts";

export type { CoverageLevel };

export interface CoverageBadgeProps {
  /** Lines covered, 0 to 100; absent: not known, drawn as a dash. */
  percent?: number;
  /** Its colour, by the user's thresholds (021 FR-007); neutral: the text colour. Default neutral. */
  level?: CoverageLevel;
  tip?: string;
  /** "Coverage" before the figure. */
  labelled?: boolean;
  /** The percent in bold. */
  strong?: boolean;
}

/** Rounded down: 94.8% is not "95%", which would be a level above the one it has. */
export const percentText = (percent: number): string => `${Math.floor(percent)}%`;

const TONE: Partial<Record<CoverageLevel, BadgeTone>> = {
  low: "danger",
  fair: "warning",
  good: "success",
};

/** Lines covered by a CI run, "65%": a ghost badge in the colour of its level. */
export function CoverageBadge({
  percent,
  level = percent === undefined ? "unknown" : "neutral",
  tip,
  labelled = false,
  strong = false,
}: CoverageBadgeProps) {
  return (
    <Badge
      ghost
      tone={TONE[level] ?? "neutral"}
      title={tip}
      data-level={level}
      className={cn(
        level === "neutral" && "text-inherit",
        level === "excellent" && "font-semibold text-gold",
        strong && "font-semibold",
      )}
    >
      {labelled ? <span className="text-fg-muted">Coverage</span> : null}
      <span>{percent === undefined ? "–" : percentText(percent)}</span>
    </Badge>
  );
}
