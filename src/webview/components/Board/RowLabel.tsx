import type { CSSProperties, HTMLAttributes, ReactNode, Ref } from "react";
import { cx } from "../cx.ts";
import b from "./board.module.css";
import { FoldButton, type Fold } from "./fold.tsx";
import s from "./RowLabel.module.css";

export interface RowLabelProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  "title" | "style" | "className" | "children"
> {
  /** The root element (a virtualised row measures it). */
  ref?: Ref<HTMLDivElement>;
  /** The row's name: text, or a badge when the badge is the name (a team's row of a person). */
  title: ReactNode;
  /** The name is a badge: it keeps its whole width, and the lines beside it (compact) give way. */
  badgeTitle?: boolean;
  fold?: Fold;
  /** Left of the name: a type badge and id, an avatar, a team badge. */
  lead?: ReactNode;
  /** Under the name (normal) or after it (compact): stats, meta, state, days off. */
  lines?: readonly ReactNode[];
  /** Small buttons: under the lines (normal), at the right (compact). */
  actions?: ReactNode;
  density?: "normal" | "compact";
  /** No fold, but its siblings fold: keeps the chevron's room so the names line up. */
  foldSpace?: boolean;
  /** The name in 600 (a team, a person); items keep 400. */
  strong?: boolean;
  className?: string;
  /** The board's own geometry (its height, a tree indent through `--row-indent`). */
  style?: CSSProperties;
}

/**
 * The left cell of one row of bars or cards (058 role 3): pinned at the left, opaque. One element,
 * so a virtualised row takes it in place of its own label cell without an extra wrapper.
 */
export function RowLabel({
  title,
  badgeTitle,
  fold,
  lead,
  lines = [],
  actions,
  density = "normal",
  foldSpace,
  strong,
  className,
  style,
  ...rest
}: RowLabelProps) {
  return (
    <div
      {...rest}
      className={cx(
        b.pinned,
        s.label,
        density === "compact" ? s.compact : (fold || foldSpace) && s.indented,
        className,
      )}
      style={style}
      data-row-label=""
    >
      <span className={cx(s.head, badgeTitle && s.whole)}>
        <FoldButton fold={fold}>
          {!fold && foldSpace && <span className={s.foldSpace} aria-hidden="true" />}
          {lead}
          <span className={cx(s.title, strong && s.strong)}>{title}</span>
        </FoldButton>
      </span>
      {lines.map((line, i) => (
        <span key={i} className={s.line}>
          {typeof line === "string" ? <span className={s.text}>{line}</span> : line}
        </span>
      ))}
      {actions && <span className={s.actions}>{actions}</span>}
    </div>
  );
}
