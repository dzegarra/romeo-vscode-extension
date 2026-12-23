import type { CSSProperties } from "react";
import s from "./NowLine.module.css";

export interface NowLineProps {
  /** Px from the left of the days: `scale.x(now)`. */
  x: number;
  /** In the lanes: above the cards (it may cross their text; zoom moves it off), below the lane labels and notes. */
  overCards?: boolean;
}

/** Now: a 2 px amber line the full height of its parent. The axis draws it in the date row, the board in the lanes. */
export function NowLine({ x, overCards = false }: NowLineProps) {
  // The one runtime value: where now is.
  return (
    <span
      className={overCards ? `${s.now} ${s.overCards}` : s.now}
      style={{ "--x": `${String(x)}px` } as CSSProperties}
      aria-hidden
    />
  );
}
