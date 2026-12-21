import { Button } from "../Button/Button.tsx";
import type { ReactNode } from "react";
import { cx } from "../cx.ts";
import { Spinner } from "../Spinner/Spinner.tsx";
import { Glyph } from "../icons.tsx";
import { WorkCard } from "../WorkCard/WorkCard.tsx";
import s from "./PrBox.module.css";

export interface PrBoxProps {
  /** "Waiting for your review", "My pull requests". */
  title: string;
  /** Shown beside the title once the read is done and there is something to count. */
  count?: number;
  /** The line under the title (overdue and due soon counts, ...). */
  sub?: ReactNode;
  /** In the head, at the right of the rule: the box's layout toggle. */
  tools?: ReactNode;
  /** The row of options under the head (Show optional, periods, ...), wrapping when narrow. */
  options?: ReactNode;
  /** Still reading: two placeholder cards, never "nothing" (constitution II). */
  loading?: boolean;
  /** The read failed: the line replaces the cards, the other box is not affected. */
  failed?: string;
  /** Retry on the failed line; without it the line has no button. */
  onRetry?: () => void;
  /** The Retry read is running: a turning glyph and "Retrying…". */
  retrying?: boolean;
  /** The line when the read is done and there are no cards. */
  empty?: string;
  /** Nothing to draw yet, or the box has no cards: the cards (a `<ul>`) when there are some. */
  children?: ReactNode;
  className?: string;
  /** `data-box` of the root: the page finds the box of a card by it. */
  id?: string;
  /** The density of the placeholder cards while loading. */
  density?: "normal" | "compact";
}

/**
 * A box of the PRs tab (020; ported from the old project's `Panel` of PrPanels.tsx): title and
 * count, a sub line, an options row, then the cards, or one line when it is still reading, empty
 * or failed. A tree item of the tab's tree.
 */
export function PrBox({
  title,
  count,
  sub,
  tools,
  options,
  loading,
  failed,
  onRetry,
  retrying,
  empty,
  children,
  className,
  id,
  density = "normal",
}: PrBoxProps) {
  const counted = count !== undefined && failed === undefined && !loading;
  return (
    <li
      data-box={id}
      className={cx(s.root, className)}
      role="treeitem"
      aria-level={1}
      aria-expanded
      tabIndex={-1}
      aria-label={counted ? `${title}, ${count}` : title}
    >
      <div className={s.head}>
        <span className={s.title}>{title}</span>
        {counted ? <span className={s.count}>{count}</span> : null}
        <span className={s.rule} />
        {tools}
      </div>
      {sub && counted ? <div className={s.sub}>{sub}</div> : null}
      {options ? <div className={s.options}>{options}</div> : null}
      {failed !== undefined ? (
        <div className={cx(s.note, s.failed, "prs-note-failed")} role="status">
          <Glyph name="alert" size={13} />
          <span className={s.failedText}>{failed}</span>
          {retrying ? (
            <span className={s.busy} role="status" title="Retrying…">
              <Spinner size={12} />
              Retrying…
            </span>
          ) : onRetry ? (
            <Button variant="link" compact onClick={onRetry}>
              Retry
            </Button>
          ) : null}
        </div>
      ) : loading ? (
        <div className={s.skeletons} role="status" aria-label={`Loading ${title}`}>
          {["a", "b"].map((k) => (
            <WorkCard
              key={k}
              card={{ key: `${id ?? "box"}:${k}`, tone: "neutral" }}
              skeleton={3}
              density={density}
              label="Loading"
            />
          ))}
        </div>
      ) : count === 0 && empty ? (
        <div className={s.note}>{empty}</div>
      ) : (
        children
      )}
    </li>
  );
}

/** The sub line of the reviews box (020 FR-006): the non-zero parts of "N overdue · M due soon". */
export function LateSub({ overdue = 0, dueSoon = 0 }: { overdue?: number; dueSoon?: number }) {
  if (!overdue && !dueSoon) return null;
  return (
    <>
      {overdue ? <span className={s.overdue}>{overdue} overdue</span> : null}
      {overdue && dueSoon ? <span className={s.dot}>·</span> : null}
      {dueSoon ? <span className={s.dueSoon}>{dueSoon} due soon</span> : null}
    </>
  );
}

/** The sub line of the mine box: what the options hide, "1 draft hidden · 1 completed hidden" (020 FR-015). */
export function HiddenSub({ drafts = 0, completed = 0 }: { drafts?: number; completed?: number }) {
  if (!drafts && !completed) return null;
  return (
    <>
      {drafts ? <span>{drafts === 1 ? "1 draft hidden" : `${drafts} drafts hidden`}</span> : null}
      {drafts && completed ? <span className={s.dot}>·</span> : null}
      {completed ? <span>{completed} completed hidden</span> : null}
    </>
  );
}

/** A thin labelled line inside a box: "Optional", "Reviewed · 2", "Completed · 1" (020 FR-005, FR-015). */
export function BoxDivider({ label, text }: { label: string; text?: string }) {
  return (
    <li className={s.divider} role="separator" aria-label={label}>
      <span>{text ?? label}</span>
      <span className={s.rule} />
    </li>
  );
}

/** The thin line before the first optional review, when required ones come before it (020 FR-005). */
export function OptionalDivider() {
  return <BoxDivider label="Optional reviews" text="Optional" />;
}
