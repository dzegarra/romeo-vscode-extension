import type { CSSProperties } from "react";
import type { CadenceSprint } from "../../../core/planner/cadences.ts";
import type { Day } from "../../../core/planner/dates.ts";
import { dayX } from "../../../core/planner/geometry.ts";
import { cadenceSlots } from "../../../core/planner/slots.ts";
import styles from "./PlannerCells.module.css";

export interface PlannerCellsProps {
  /** The sprints of the lane's own team (its cadence), in order; projected ones are hatched. */
  sprints: readonly CadenceSprint[];
  /** The first day of the days area (x = 0). */
  releaseStart: Day;
  pxPerWeek: number;
  /** Today: the sprint it falls in gets the current band. */
  today?: Day;
}

/** Narrower than this a gap shows no text. */
const GAP_TEXT_MIN = 64;

/** The backdrop of a lane: a line where each sprint of its team starts, a band on the current one, hatching on projected ones, dashed edges and "No sprint" on a gap. */
export function PlannerCells({ sprints, releaseStart, pxPerWeek, today }: PlannerCellsProps) {
  const { slots, gaps } = cadenceSlots(sprints);
  const x = (day: Day): number => dayX(day, releaseStart, pxPerWeek);
  const box = (from: Day, to: Day): CSSProperties => ({
    left: x(from),
    width: x(to) - x(from),
  });
  return (
    <div className={styles.cells} aria-hidden="true">
      {slots.map((s) => {
        const current = today !== undefined && today >= s.from && today < s.to;
        return (
          <span key={s.sprint.start}>
            {current && <span className={styles.band} style={box(s.from, s.to)} />}
            {s.projected && <span className={styles.projected} style={box(s.from, s.to)} />}
            {x(s.from) > 0 && <span className={styles.line} style={{ left: x(s.from) }} />}
          </span>
        );
      })}
      {gaps.map((g) => (
        <span key={g.from} className={styles.gap} style={box(g.from, g.to)}>
          {x(g.to) - x(g.from) >= GAP_TEXT_MIN ? "No sprint" : ""}
        </span>
      ))}
    </div>
  );
}
