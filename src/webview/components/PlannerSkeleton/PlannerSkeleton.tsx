import type { CSSProperties } from "react";
import { LABEL_W } from "../../../core/planner/geometry.ts";
import s from "./PlannerSkeleton.module.css";

/** The bars of each lane, `[left, width]` in percent of the days area: one row of bars, so they never touch. */
export const SKELETON_LANES = [
  [
    [0, 22],
    [24, 34],
    [60, 26],
  ],
  [
    [6, 30],
    [40, 24],
  ],
  [
    [0, 40],
    [44, 30],
  ],
  [[12, 36]],
] as const;

export interface PlannerSkeletonProps {
  /** The accessible name while loading. */
  label?: string;
}

/** Grey lanes that shimmer where the planner will be: the label of each lane and a few bars. */
export function PlannerSkeleton({ label = "Loading the release" }: PlannerSkeletonProps) {
  return (
    <div
      className={s.skeleton}
      style={{ "--label-width": `${String(LABEL_W)}px` } as CSSProperties}
      aria-busy="true"
      aria-label={label}
    >
      {SKELETON_LANES.map((bars, lane) => (
        // The lanes are fixed: their position is their identity
        <div className={s.lane} key={lane}>
          <div className={s.label}>
            <span
              className={s.line}
              style={{ width: "calc(var(--space-6) * 4.5)", height: "var(--space-3)" }}
            />
            <span
              className={s.line}
              style={{ width: "calc(var(--space-6) * 3.5)", height: "var(--space-2)" }}
            />
          </div>
          <div className={s.bars}>
            {bars.map(([left, width], index) => (
              <span
                key={index}
                className={s.bar}
                style={{ left: `${String(left)}%`, width: `${String(width)}%` }}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
