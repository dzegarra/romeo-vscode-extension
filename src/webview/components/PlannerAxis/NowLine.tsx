import type { CSSProperties } from "react";
import s from "./PlannerAxis.module.css";

export interface NowLineProps {
  /** Pixels from the left of the days area: the middle of today (`dayX(today + 0.5)`). */
  x: number;
  /** In the lanes: above the cards (it may cross their text; zoom moves it off), below the lane labels and notes. */
  overCards?: boolean;
}

/** Today's line: 2 px amber, the full height of its parent. The axis draws it in the date row, the board in the lanes. */
export function NowLine({ x, overCards = false }: NowLineProps) {
  // The one runtime value: where today is.
  return (
    <span
      className={overCards ? `${s.now} ${s.overCards}` : s.now}
      style={{ "--x": `${String(x)}px` } as CSSProperties}
      aria-hidden
    />
  );
}
