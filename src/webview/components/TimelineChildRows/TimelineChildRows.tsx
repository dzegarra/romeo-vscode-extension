import { motion, useReducedMotion } from "motion/react-sync";
import type { CSSProperties } from "react";
import { layoutMarks, marksAtRest, mergeSpans } from "../../../core/timeline/layout.ts";
import type { Mark, RowAction, TimelineRow as Row } from "../../../core/timeline/types.ts";
import {
  CHILD_ELBOW,
  CHILD_ENTER,
  CHILD_GROUP,
  CHILD_LANE,
  CHILD_STEM,
  type ChildMotion,
} from "../../motion.tsx";
import { RowLabel } from "../Board/RowLabel.tsx";
import { Avatar } from "../Avatar/Avatar.tsx";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { SprintChip } from "../SprintChip/SprintChip.tsx";
import { sprintShort } from "../../../core/timeline/sprintShort.ts";
import { PR_ABBREV } from "../../../core/cards/refAbbrev.ts";
import { Hint } from "../Hint/Hint.tsx";
import { Badge, Bar, MarkView, day, itemTarget } from "../TimelineRow/parts.tsx";
import { daysWidth } from "../dayGrid.ts";
import r from "../TimelineRow/TimelineRow.module.css";
import s from "./TimelineChildRows.module.css";

export interface TimelineChildRowsProps {
  /** The pull request and task rows of an expanded item, in order. */
  rows: Row[];
  density: "normal" | "compact";
  dayCount: number;
  /** The parent's process colour: the tree lines take it. */
  colour?: string;
  /** Show every event of a pull request at rest, not only the problems. */
  eventsAlwaysVisible?: boolean;
  /** While the page is finding (042/FR-004): the ids of the rows that match, joined by a space. */
  lit?: string | undefined;
  /** The id of the current match, when it is one of these rows. */
  current?: string | undefined;
  /** The id of the row just jumped to. */
  flashed?: string | undefined;
  onOpenItem?: (id: number, kind: "item" | "pr") => void;
  /** The row's button was used (Create pull request): the page posts `createPr {taskId}`. */
  onAction?: (action: RowAction) => void;
  /** A pull request row got the pointer or the focus: the host reads its commits once. */
  onHoverPr?: (key: string) => void;
}

/** The key the host knows a pull request by: its id as a string (`openPr`, `hoverPr`). */
export const prKey = (row: Row): string | undefined =>
  row.label.ref.kind === "pr" ? String(row.label.ref.id) : undefined;

const EVENT_NAME: Record<Mark["kind"], string> = {
  push: "Push",
  ci: "CI",
  reviewer: "Reviewer",
  vote: "Vote",
  comment: "Comments",
  autoComplete: "Auto-complete",
  conflict: "Merge conflicts",
  finish: "Finished",
};

function Event({ mark, rest, compact }: { mark: Mark; rest: boolean; compact: boolean }) {
  const lines = mark.tooltip.length ? mark.tooltip : [EVENT_NAME[mark.kind]];
  // Several comments are one bigger dot: how many is said here, over who wrote each.
  const text =
    mark.kind === "comment" && lines.length > 1
      ? [`${String(mark.count)} comments`, ...lines]
      : lines;
  const bubble = (
    <>
      {text.map((line, i) => (
        <span key={i} className={s.tipLine}>
          {line}
        </span>
      ))}
    </>
  );
  const label = text.join(". ");
  let body;
  if (mark.kind === "reviewer" || mark.kind === "vote") {
    body = (
      <span
        className={cx(
          s.mk,
          s.person,
          mark.kind === "reviewer" && s.added,
          mark.tone === "ok" && s.voteOk,
          mark.tone === "warn" && s.voteWait,
          mark.tone === "bad" && s.voteNo,
        )}
        tabIndex={0}
        aria-label={label}
      >
        <Avatar name={mark.person} person={mark.personKey} size={compact ? "xs" : "sm"} />
      </span>
    );
  } else {
    const kind =
      mark.kind === "ci"
        ? mark.tone === "bad"
          ? s.ciFail
          : s.ciPass
        : mark.kind === "conflict"
          ? s.conflict
          : mark.kind === "autoComplete"
            ? s.auto
            : mark.kind === "comment"
              ? cx(s.comment, mark.count > 1 && s.comments)
              : s.push;
    body = (
      <span className={cx(s.mk, kind)} tabIndex={0} role="img" aria-label={label}>
        {mark.kind === "ci" ? (
          <Glyph name={mark.tone === "bad" ? "x" : "check"} size={11} />
        ) : mark.kind === "conflict" ? (
          <Glyph name="alert" size={11} />
        ) : mark.kind === "autoComplete" ? (
          <Glyph name="git-pr" size={11} />
        ) : null}
        {mark.count > 1 && mark.kind !== "push" && mark.kind !== "comment" ? mark.count : null}
      </span>
    );
  }
  return (
    <span className={cx(s.event, !rest && s.onHover)} style={{ left: day(mark.at) }}>
      <Hint text={bubble}>{body}</Hint>
    </span>
  );
}

function ChildRow({
  row,
  last,
  index,
  reduce,
  density,
  dayCount,
  eventsAlwaysVisible,
  onOpenItem,
  onAction,
  onHoverPr,
  lit,
  current,
  flashed,
}: Omit<TimelineChildRowsProps, "rows" | "colour"> & {
  row: Row;
  last: boolean;
  index: number;
  reduce: boolean;
}) {
  const compact = density === "compact";
  const { label } = row;
  const key = prKey(row);
  const sub = label.subtitle ?? label.state;
  const isPr = key !== undefined;
  const twoLine = !compact && isPr;
  const spans = mergeSpans(row.spans);
  const finish = row.marks.filter((m) => m.kind === "finish");
  const isCurrent = current === row.id;
  const events = layoutMarks(row.marks.filter((m) => m.kind !== "finish"));
  const atRest = new Set(marksAtRest(events));
  const last_ = spans.at(-1);
  const hover = key && onHoverPr ? () => onHoverPr(key) : undefined;
  const end = last_?.to ?? 0;
  // What links the row to the user is said after the bar and after its last event, not under it.
  const clearOfMarks = Math.max(end, ...row.marks.map((m) => m.at));
  // Each animated element reads its timing from this (motion.tsx).
  const m: ChildMotion = {
    index,
    reduce,
  };
  return (
    <div
      className={cx(
        r.row,
        compact ? r.compact : r.normal,
        isPr && r.pr,
        r.child,
        !isPr && s.task,
        s.row,
        compact && s.compactRow,
        eventsAlwaysVisible && s.always,
        flashed === row.id && r.flashed,
      )}
      style={{ ["--days" as string]: dayCount }}
      data-row-id={row.id}
      data-lit={lit?.split(" ").includes(row.id) || undefined}
      data-current={isCurrent || undefined}
      {...itemTarget(row)}
      data-read-only={row.readOnly || undefined}
      data-pr={key}
      aria-busy={row.busy || undefined}
      onMouseEnter={hover}
      onFocus={hover}
    >
      <RowLabel
        density={density}
        style={{ ["--row-indent" as string]: "var(--space-6)" }}
        lead={
          <>
            <motion.span className={s.elbow} aria-hidden="true" variants={CHILD_ELBOW} custom={m} />
            {last ? null : (
              <motion.span className={s.stem} aria-hidden="true" variants={CHILD_STEM} custom={m} />
            )}
            <motion.span className={r.badges} variants={CHILD_ENTER} custom={m}>
              {twoLine ? (
                // 022: the task, the PR, then (in the lines) the sprint and the PR state.
                <>
                  {label.linkedRef ? (
                    <Badge
                      info={label.linkedRef}
                      title={label.title}
                      onOpenItem={onOpenItem}
                      abbrev={label.abbrev}
                    />
                  ) : null}
                  <Badge
                    info={label.ref}
                    title={label.title}
                    onOpenItem={onOpenItem}
                    abbrev={label.pr?.abbrev ?? PR_ABBREV}
                  />
                </>
              ) : (
                <>
                  <Badge info={label.ref} title={label.title} onOpenItem={onOpenItem} />
                  {label.linkedRef ? (
                    <Badge info={label.linkedRef} title={label.title} onOpenItem={onOpenItem} />
                  ) : null}
                </>
              )}
            </motion.span>
          </>
        }
        title={
          <motion.span title={label.title} variants={CHILD_ENTER} custom={m}>
            {label.title}
          </motion.span>
        }
        lines={
          twoLine
            ? [
                <motion.span key="l" className={s.lineMotion} variants={CHILD_ENTER} custom={m}>
                  {label.sprint ? (
                    <SprintChip {...label.sprint} />
                  ) : label.sprintName ? (
                    <span className={s.sprintName} title={label.sprintName}>
                      {sprintShort(label.sprintName)}
                    </span>
                  ) : null}
                  {label.state ? (
                    <>
                      {label.sprint || label.sprintName ? <span className={r.sep}>·</span> : null}
                      <span className={r.state}>{label.state}</span>
                    </>
                  ) : null}
                </motion.span>,
              ]
            : sub
              ? [
                  <motion.span key="l" className={s.sub} variants={CHILD_ENTER} custom={m}>
                    {sub}
                  </motion.span>,
                ]
              : []
        }
      />
      <motion.div className={r.lane} variants={CHILD_LANE} custom={m}>
        {spans.map((span) => (
          <Bar key={`${span.kind}${span.from}`} span={span} ringed={isCurrent && span === last_} />
        ))}
        {events.map((m) => (
          <Event
            key={`${m.kind}${m.at}${m.tone ?? ""}`}
            mark={m}
            rest={atRest.has(m) || Boolean(eventsAlwaysVisible)}
            compact={compact}
          />
        ))}
        {finish.map((m) => (
          <MarkView key={`f${m.at}`} mark={m} />
        ))}
        {row.side || row.linkText ? (
          <span
            className={cx(
              s.note,
              !row.linkText && row.side?.tone === "warn" && s.warn,
              !row.linkText && row.side?.tone === "bad" && s.bad,
            )}
            style={
              row.linkText
                ? { left: day(clearOfMarks), marginLeft: "var(--space-2)" }
                : { left: day(end) }
            }
            title={row.side?.tooltip?.join("\n")}
          >
            {row.linkText ? (
              <>
                {row.side ? (
                  <span
                    className={cx(
                      row.side.tone === "warn" && s.warn,
                      row.side.tone === "bad" && s.bad,
                    )}
                  >
                    {row.side.text}
                  </span>
                ) : null}
                <span className={cx(s.link, row.linkTone === "link" ? s.linkInfo : s.linkNeed)}>
                  {row.linkText}
                </span>
              </>
            ) : (
              row.side?.text
            )}
          </span>
        ) : null}
        {/* Another person's row has no button, whatever the model says (015 FR-010). */}
        {row.action && !row.readOnly ? (
          <span
            className={s.action}
            style={
              { left: `min(${day(end)}, calc(${daysWidth} - var(--action-w)))` } as CSSProperties
            }
          >
            <Button
              variant="secondary"
              compact
              icon={row.action.kind === "createPr" ? "git-pr" : undefined}
              onClick={() => row.action && onAction?.(row.action)}
            >
              {row.action.label}
            </Button>
          </span>
        ) : null}
        {row.busy ? (
          <span className={s.reading} style={{ left: day(spans[0]?.from ?? 0) }} role="status">
            reading history…
          </span>
        ) : null}
        {row.error ? (
          <span className={s.failed} style={{ left: day(end) }} title={row.error}>
            History could not be read
          </span>
        ) : null}
      </motion.div>
    </div>
  );
}

/**
 * The children of an expanded item on the Sprint timeline (014): its pull requests, then its
 * tasks without one. A pull request shows its problems at rest (a failed CI run, conflicts) and
 * every event on hover or focus; it is faded when merged; a task without a pull request carries
 * the Create pull request button.
 */
export function TimelineChildRows({ rows, colour, ...rest }: TimelineChildRowsProps) {
  const reduce = useReducedMotion() ?? false;
  return (
    <motion.div
      className={s.group}
      variants={CHILD_GROUP}
      initial="enter"
      animate="open"
      exit="exit"
      custom={reduce}
      style={colour ? { ["--t" as string]: colour } : undefined}
    >
      {rows.map((row, i) => (
        <ChildRow
          key={row.id}
          row={row}
          last={i === rows.length - 1}
          index={i}
          reduce={reduce}
          {...rest}
        />
      ))}
    </motion.div>
  );
}
