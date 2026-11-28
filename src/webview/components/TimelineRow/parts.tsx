import type { Mark, RefInfo, Span } from "../../../core/timeline/types.ts";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import { dayX, daySpan } from "../TimelineAxis/grid.ts";
import s from "./TimelineRow.module.css";

export const TONE_CLASS = {
  yourMove: s.you,
  notReached: s.todo,
  inFlight: s.flight,
} as const;
export const day = dayX;

export function Badge({
  info,
  compact,
  title,
  onOpenItem,
}: {
  info: RefInfo;
  compact: boolean;
  title: string;
  onOpenItem: ((id: number, kind: "item" | "pr") => void) | undefined;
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
  if (span.kind === "phase") {
    const phase = span.phase;
    return cx(
      s.phase,
      phase === "implementation" && s.phaseImpl,
      phase === "draft" && s.phaseDraft,
      phase === "review" && s.phaseReview,
      phase === "ready" && s.phaseReady,
      span.dashed && s.dashed,
      span.hatched && s.todoBar,
    );
  }
  if (span.hatched) return cx(s.state, s.proposed);
  return cx(s.state, span.dashed ? s.review : s.progress);
}

export function Bar({ span }: { span: Span }) {
  return (
    <span
      className={cx(
        s.bar,
        spanClass(span),
        span.approximate && s.approx,
        span.asleep && s.asleep,
      )}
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

export function MarkView({ mark }: { mark: Mark }) {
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
