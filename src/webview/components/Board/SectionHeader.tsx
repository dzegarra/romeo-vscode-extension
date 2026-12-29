import { LABEL_EDGE } from "../../useLiveLabelWidth.ts";
import type { CSSProperties, HTMLAttributes, ReactNode, Ref } from "react";
import { cx } from "../cx.ts";
import b from "./board.module.css";
import { FoldButton, rowClick, type Fold } from "./fold.tsx";
import s from "./SectionHeader.module.css";

export interface SectionHeaderProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  "title" | "style" | "className" | "children"
> {
  /** The root element (a virtualised row measures it). */
  ref?: Ref<HTMLDivElement>;
  /** The person's or the team's name. */
  title: string;
  fold?: Fold;
  /** Left of the name: an avatar, a team badge. */
  lead?: ReactNode;
  /** After the name: a count, the teams, ▲/▽. In a column, under the name. */
  meta?: ReactNode;
  /** At the right of the pinned cell: small buttons ("Days off…"). */
  actions?: ReactNode;
  /**
   * The board's widgets over the days (meters, day bars, OFF tabs, a summary): right of the pinned
   * cell in a row; in a column, the section's first row, beside the cell, with `laneLabel` pinned (no label: no pinned cell).
   */
  lane?: ReactNode;
  /**
   * `column` only: the pinned label of the section's first row ("Team sprints", "3 open · 1 done").
   * Folded, it is not drawn: the cell takes its place.
   */
  laneLabel?: ReactNode;
  /** `column` only, folded: at the right of the name, in place of `meta`. */
  foldedMeta?: ReactNode;
  /** `column` only, folded: a second line under the name. */
  foldedLine?: ReactNode;
  /** The section's colour (a team's, a person's avatar colour): the row's tint, the cell's tint and bar, the chevron. */
  colour?: string;
  /** `row` (default): a header row above the section's rows. `column`: a cell at the left of its rows (`children`). */
  placement?: "row" | "column";
  /** `column` only: the section's rows, beside the cell. */
  children?: ReactNode;
  className?: string;
  /** The board's own geometry: the row's height, its sticky top, its width. */
  style?: CSSProperties;
}

/**
 * The header of one person's or one team's block on a board (058 role 3). The shell gives every
 * board the same name type, padding, chevron, stickiness and tint; the board fills the slots.
 */
export function SectionHeader({
  title,
  fold,
  lead,
  meta,
  actions,
  lane,
  laneLabel,
  foldedMeta,
  foldedLine,
  colour,
  placement = "row",
  children,
  className,
  style,
  ...rest
}: SectionHeaderProps) {
  const vars = { ...(colour ? { "--sc": colour } : {}), ...style } as CSSProperties;
  const name = (
    <FoldButton fold={fold} label={`Click to fold or unfold ${title}`}>
      {lead}
      <span className={s.title} title={title}>
        {title}
      </span>
    </FoldButton>
  );
  if (placement === "column") {
    // Folded: the cell covers both pinned columns and the section is as tall as its first row.
    const folded = fold !== undefined && !fold.open;
    const cellMeta = folded ? (foldedMeta ?? meta) : meta;
    return (
      <div
        {...rest}
        className={cx(s.band, folded && s.folded, className)}
        style={vars}
        data-section-header="column"
      >
        <div className={cx(b.pinned, s.column)} data-pinned="">
          <div
            className={
              folded
                ? cx(s.foldedInner, s.foldable, laneLabel !== undefined && s.spanLabel)
                : s.columnInner
            }
            data-section-cell=""
            {...LABEL_EDGE}
            onClick={folded ? rowClick(fold) : undefined}
          >
            {name}
            {cellMeta && <span className={s.columnMeta}>{cellMeta}</span>}
            {actions && <span className={s.actions}>{actions}</span>}
            {folded && foldedLine && <div className={s.foldedLine}>{foldedLine}</div>}
          </div>
        </div>
        <div className={s.columnRows}>
          {lane !== undefined && (
            <div
              className={cx(s.laneRow, fold && s.foldable)}
              data-section-lane=""
              onClick={rowClick(fold)}
            >
              {laneLabel !== undefined && (
                <div className={cx(b.pinned, s.laneCell)} data-pinned="" {...LABEL_EDGE}>
                  {folded ? null : laneLabel}
                </div>
              )}
              <div className={s.lane}>{lane}</div>
            </div>
          )}
          {children}
        </div>
      </div>
    );
  }
  return (
    <div
      {...rest}
      className={cx(s.row, fold && s.foldable, className)}
      style={vars}
      data-section-header="row"
      onClick={rowClick(fold)}
    >
      <div className={cx(b.pinned, s.cell)} data-pinned="" {...LABEL_EDGE}>
        {name}
        {meta && <span className={s.meta}>{meta}</span>}
        {actions && <span className={s.actions}>{actions}</span>}
      </div>
      {lane !== undefined && <div className={s.lane}>{lane}</div>}
    </div>
  );
}
