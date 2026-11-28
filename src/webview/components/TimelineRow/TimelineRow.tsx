import { layoutMarks, marksAtRest, mergeSpans } from "../../../core/timeline/layout.ts";
import type { Mark, RefInfo, Span, TimelineRow as Row } from "../../../core/timeline/types.ts";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import { StateMarker } from "../StateMarker/StateMarker.tsx";
import { dayX, daySpan } from "../TimelineAxis/grid.ts";
import s from "./TimelineRow.module.css";

export interface TimelineRowProps {
  row: Row;
  density: "normal" | "compact";
  /** Days the lane spans; the parent sets `--day-width` (px) and `--label-width`. */
  dayCount: number;
  /** The row just jumped to from the footer: a short highlight. */
  flashed?: boolean;
  /** A child of an expanded row (the parent passes `row.children`). */
  level?: number;
  onOpenItem?: (id: number, kind: "item" | "pr") => void;
}

const TONE_CLASS = { yourMove: s.you, notReached: s.todo, inFlight: s.flight } as const;
const day = dayX;

function Badge({
  info,
  compact,
  title,
  onOpenItem,
}: {
  info: RefInfo;
  compact: boolean;
  title: string;
  onOpenItem: TimelineRowProps["onOpenItem"];
}) {
  const onClick = onOpenItem ? () => onOpenItem(info.id, info.kind) : undefined;
  if (info.kind === "pr")
    return (
      <RefBadge
        kind="pr"
        id={info.id}
        size="sm"
        state={info.prState}
        needsYou={info.needsYou}
        title={title}
        onClick={onClick}
      />
    );
  return (
    <RefBadge
      kind="item"
      id={info.id}
      size="sm"
      type={info.type}
      category={compact ? info.state.category : undefined}
      stateName={info.state.name}
      title={title}
      onClick={onClick}
    />
  );
}

function spanClass(span: Span): string {
  if (span.kind === "phase")
    return cx(
      s.phase,
      span.phase === "draft" && s.phaseDraft,
      span.phase === "review" && s.phaseReview,
      span.phase === "ready" && s.phaseReady,
      span.dashed && s.dashed,
      span.hatched && s.todoBar,
    );
  if (span.hatched) return cx(s.state, s.proposed);
  return cx(s.state, span.dashed ? s.review : s.progress);
}

function Bar({ span }: { span: Span }) {
  return (
    <span
      className={cx(s.bar, spanClass(span), span.approximate && s.approx, span.asleep && s.asleep)}
      style={{
        ...daySpan(span.from, span.to),
        ...(span.colour ? { ["--c" as string]: span.colour } : null),
      }}
      title={span.label}
    >
      {span.asleep ? <span className={s.zz}>zz </span> : null}
      {span.label}
    </span>
  );
}

function MarkView({ mark }: { mark: Mark }) {
  const text = mark.tooltip.join("\n");
  if (mark.kind === "finish") {
    const done = mark.tone === "ok";
    return (
      <span
        className={cx(s.finish, done ? s.done : s.removed)}
        style={{ left: day(mark.at) }}
        title={text}
        role="img"
        aria-label={text || (done ? "Completed" : "Removed")}
      >
        <Glyph name={done ? "check" : "x"} size={11} />
      </span>
    );
  }
  const bad = mark.kind === "ci" && mark.tone === "bad";
  return (
    <span
      className={cx(s.mark, bad ? s.markBad : s.markWarn)}
      style={{ left: day(mark.at) }}
      title={text}
      role="img"
      aria-label={text || mark.kind}
    >
      <Glyph name={bad ? "x" : "alert"} size={11} />
      {mark.count > 1 ? mark.count : null}
    </span>
  );
}

/**
 * One row of the Sprint timeline (014): a sticky label on the left and the bars and marks of
 * the item on the lane, positioned in days (`left = day * --day-width`).
 */
export function TimelineRow({
  row,
  density,
  dayCount,
  flashed,
  level = 0,
  onOpenItem,
}: TimelineRowProps) {
  const compact = density === "compact";
  const { label } = row;
  const spans = mergeSpans(row.spans);
  const finish = row.marks.filter((m) => m.kind === "finish");
  const problems = marksAtRest(layoutMarks(row.marks.filter((m) => m.kind !== "finish")));
  const last = spans.at(-1);
  const isPr = label.ref.kind === "pr";
  const title = `${label.title}`;
  return (
    <>
      <div
        className={cx(
          s.row,
          compact ? s.compact : s.normal,
          isPr && s.pr,
          level > 0 && s.child,
          row.dimmed && s.dimmed,
          flashed && s.flashed,
        )}
        style={{ ["--days" as string]: dayCount }}
        data-row-id={row.id}
        aria-busy={row.busy || undefined}
      >
        <div className={s.label}>
          <span className={s.l1}>
            <Badge info={label.ref} compact={compact} title={title} onOpenItem={onOpenItem} />
            {label.linkedRef ? (
              <Badge
                info={label.linkedRef}
                compact={compact}
                title={title}
                onOpenItem={onOpenItem}
              />
            ) : null}
            <span className={cx(s.title, row.kind === "item" && s.strong)} title={label.title}>
              {label.title}
            </span>
            {compact && label.here ? <span className={s.dot} title="Checked out here" /> : null}
          </span>
          {compact ? null : (
            <span className={s.l2}>
              {label.ref.kind === "item" ? (
                <StateMarker state={label.ref.state} size="sm" />
              ) : label.state ? (
                <span className={s.state}>{label.state}</span>
              ) : null}
              {label.here ? (
                <span className={s.here} title="Its branch is checked out in this window">
                  <span className={s.dot} aria-hidden="true" />
                  here
                </span>
              ) : null}
              {label.next ? (
                <span className={cx(s.next, TONE_CLASS[label.next.tone])}>{label.next.text}</span>
              ) : null}
            </span>
          )}
        </div>
        <div className={s.lane}>
          {spans.map((span) => (
            <Bar key={`${span.kind}${span.from}`} span={span} />
          ))}
          {problems.map((m) => (
            <MarkView key={`${m.kind}${m.at}`} mark={m} />
          ))}
          {finish.map((m) => (
            <MarkView key={`f${m.at}`} mark={m} />
          ))}
          {row.side ? (
            <span
              className={cx(
                s.side,
                row.side.tone === "warn" && s.sideWarn,
                row.side.tone === "bad" && s.sideBad,
              )}
              style={{ left: day(last?.to ?? 0) }}
              title={row.side.tooltip?.join("\n")}
            >
              {row.side.text}
            </span>
          ) : null}
          {row.busy ? <span className={s.loading}>Loading the history</span> : null}
          {row.error ? <span className={cx(s.side, s.sideBad)}>{row.error}</span> : null}
        </div>
      </div>
      {row.children?.map((child) => (
        <TimelineRow
          key={child.id}
          row={child}
          density={density}
          dayCount={dayCount}
          level={level + 1}
          onOpenItem={onOpenItem}
        />
      ))}
    </>
  );
}
