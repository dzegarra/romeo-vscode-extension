import type { Mark, RefInfo, Span, TimelineRow } from "../../../core/timeline/types.ts";
import { dayText } from "../../../core/timeline/phases.ts";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { RefBadge } from "../RefBadge/RefBadge.tsx";
import { dayX, daySpan } from "../dayGrid.ts";
import s from "./TimelineRow.module.css";

export const TONE_CLASS = {
  yourMove: s.you,
  notReached: s.todo,
  inFlight: s.flight,
} as const;
export const day = dayX;

export function Badge({
  info,
  title,
  onOpenItem,
  tabIndex,
  abbrev,
}: {
  info: RefInfo;
  title: string;
  onOpenItem: ((id: number, kind: "item" | "pr") => void) | undefined;
  /** `0` where the badge opens the hover card by keyboard focus. */
  tabIndex?: 0;
  /** 022: the type abbreviation (`PBI`, `PR`) between the icon and the id; normal density only. */
  abbrev?: string;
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
        {...(abbrev ? { abbrev } : {})}
      />
    );
  return (
    <RefBadge
      kind="item"
      id={info.id}
      size="sm"
      type={info.type}
      category={info.state.category}
      stateName={info.state.name}
      title={title}
      onClick={onClick}
      {...(abbrev ? { abbrev } : {})}
      {...(tabIndex === undefined ? {} : { tabIndex })}
    />
  );
}

function spanClass(span: Span): string {
  if (span.afterVote) return cx(s.afterVote);
  if (span.waiting)
    return cx(
      s.waitBar,
      span.waitTone === "dueSoon" && s.waitSoon,
      span.waitTone === "overdue" && s.waitOver,
      span.dashed && s.waitForecast,
    );
  if (span.kind === "phase") {
    const phase = span.phase;
    return cx(
      s.phase,
      phase === "implementation" && s.phaseImpl,
      phase === "draft" && s.phaseDraft,
      phase === "review" && s.phaseReview,
      phase === "ready" && s.phaseReady,
      span.dashed && s.dashed,
      span.notStarted !== undefined && s.todoBar,
    );
  }
  if (span.notStarted !== undefined) {
    const look = { light: s.nsLight, strong: s.nsStrong, custom: s.nsCustom }[span.notStarted];
    return cx(s.state, s.proposed, look);
  }
  return cx(s.state, span.dashed ? s.review : s.progress);
}

/** The zZ mark's text: how long nothing moved. */
function asleepLabel(days?: number): string {
  return days === undefined
    ? "No recent update"
    : `No update for ${days} working ${days === 1 ? "day" : "days"}`;
}

/** "<label> · Fr 13 → Su 15" when the bar knows its dates, else its label. */
export const barTitle = (span: Span): string =>
  span.start !== undefined && span.end !== undefined
    ? `${span.label} · ${dayText(span.start)} → ${dayText(span.end)}`
    : span.label;

export function Bar({ span, ringed }: { span: Span; ringed?: boolean | undefined }) {
  return (
    <span
      className={cx(
        s.bar,
        spanClass(span),
        span.approximate && s.approx,
        span.asleep && s.asleep,
        ringed && s.ringed,
      )}
      style={{
        ...daySpan(span.from, span.to),
        ...(span.colour ? { ["--c" as string]: span.colour } : null),
      }}
      title={barTitle(span)}
    >
      {/* The forecast to the due moment carries no text, as the old Legend. */}
      {span.waiting && span.dashed ? null : span.label}
      {span.asleep ? (
        <>
          {" "}
          <span
            className={s.zz}
            role="img"
            title={asleepLabel(span.asleepDays)}
            aria-label={asleepLabel(span.asleepDays)}
          >
            zZ
          </span>
        </>
      ) : null}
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
  if (mark.kind === "vote") {
    const tone = mark.tone ?? "warn";
    return (
      <span
        className={cx(s.finish, tone === "ok" ? s.done : tone === "bad" ? s.voteBad : s.voteWarn)}
        style={{ left: day(mark.at) }}
        title={text}
        role="img"
        aria-label={text || "Your vote"}
      >
        <Glyph name={tone === "ok" ? "check" : tone === "bad" ? "x" : "alert"} size={11} />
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
 * The row of a work item (an item or a task row) is a menu target (017): the attributes
 * `markMenuTargets` reads. A pull request row has none here (the model holds no repository).
 */
export function itemTarget(row: TimelineRow): Record<string, string | number> {
  const ref = row.label.ref;
  return ref.kind === "item" ? { "data-id": ref.id, "data-type-name": ref.type.name } : {};
}
