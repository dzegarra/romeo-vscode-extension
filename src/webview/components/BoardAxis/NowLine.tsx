import { LABEL_EDGE } from "../../useLiveLabelWidth.ts";
import type { CSSProperties } from "react";
import s from "./NowLine.module.css";

export interface NowLineProps {
  /** Px from the left of the days: `scale.x(now)`. */
  x: number;
  /** The board's one line down its lanes: above the cards and the header rows, gone where the pinned columns start. */
  lanes?: boolean;
}

/** Now: a 2 px amber line the full height of its parent. The axis draws it in the date row, the board in the lanes. */
export function NowLine({ x, lanes = false }: NowLineProps) {
  // The one runtime value: where now is.
  return (
    <span
      className={lanes ? `${s.now} ${s.lanes}` : s.now}
      style={{ "--x": `${String(x)}px` } as CSSProperties}
      aria-hidden
      {...(lanes ? LABEL_EDGE : {})}
    />
  );
}
