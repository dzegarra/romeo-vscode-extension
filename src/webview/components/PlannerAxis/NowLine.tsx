import type { CSSProperties } from "react";
import s from "./PlannerAxis.module.css";

export interface NowLineProps {
  /** Pixels from the left of the days area: the middle of today (`dayX(today + 0.5)`). */
  x: number;
}

/** Today's line: 2 px amber, the full height of its parent. The axis draws it in the date row, the board in the lanes. */
export function NowLine({ x }: NowLineProps) {
  // The one runtime value: where today is.
  return (
    <span className={s.now} style={{ "--x": `${String(x)}px` } as CSSProperties} aria-hidden />
  );
}
