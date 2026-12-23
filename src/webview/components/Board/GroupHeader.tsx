import type { CSSProperties, ReactNode } from "react";
import { cx } from "../cx.ts";
import b from "./board.module.css";
import { FoldButton, rowClick, type Fold } from "./fold.tsx";
import s from "./GroupHeader.module.css";

export interface GroupHeaderProps {
  /** The group's name, as the board gives it; drawn in capitals. */
  title: string;
  fold?: Fold;
  /** After the name: "2", "3 items". */
  count?: string;
  /** `warning`: a group that needs attention ("No activity"). */
  tone?: "default" | "warning";
  /** A small button ("Set activities…"), first over the days: the pinned cell keeps the name whole. */
  actions?: ReactNode;
  /** Over the days: the board's widgets (load meters). */
  lane?: ReactNode;
  className?: string;
  /** The board's own geometry: its sticky top, its width. */
  style?: CSSProperties;
}

/** The header of a group of rows inside a section (058 role 3): the Capacity planner's look on every board. */
export function GroupHeader({
  title,
  fold,
  count,
  tone = "default",
  actions,
  lane,
  className,
  style,
}: GroupHeaderProps) {
  return (
    <div
      className={cx(s.row, fold && s.foldable, className)}
      style={style}
      data-group-header=""
      onClick={rowClick(fold)}
    >
      <div className={cx(b.pinned, s.cell)}>
        <FoldButton fold={fold} label={`Click to fold or unfold ${title}`}>
          <span className={cx(s.title, tone === "warning" && s.warning)}>{title}</span>
          {count && <span className={s.count}>{count}</span>}
        </FoldButton>
      </div>
      {(lane !== undefined || actions) && (
        <div className={s.lane}>
          {actions && <span className={s.actions}>{actions}</span>}
          {lane}
        </div>
      )}
    </div>
  );
}
