import type { CSSProperties } from "react";
import type { PrPhasesModel } from "../../protocol.ts";
import { cx } from "../cx.ts";
import { Skeleton } from "../Skeleton/Skeleton.tsx";
import s from "./PhaseTimeline.module.css";

export interface PhaseTimelineProps {
  phases: PrPhasesModel;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Mon 9:00" from an ISO date; an unreadable date gives "". */
export function whenText(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${DAYS[d.getDay()]} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
}

const pct = (n: number): string => `${Math.round(n * 10000) / 100}%`;
const place = (from: number, width?: number): CSSProperties => ({
  left: pct(from),
  ...(width === undefined ? {} : { width: pct(width) }),
});

/**
 * The phases of a completed pull request (020 FR-011), ported from the old project's `PhaseTimeline`:
 * the total working time, a band per phase, a mark per vote, push and publication, the legend.
 */
export function PhaseTimeline({ phases }: PhaseTimelineProps) {
  const { segments, events, totals, total } = phases;
  const first = segments[0];
  const last = segments.at(-1);
  if (!first || !last) return null;
  const a = whenText(first.start);
  const b = whenText(last.end);
  return (
    <div className={s.root} role="group" aria-label={`Took ${total}`} data-phases="">
      <div className={s.head}>
        <span className={s.total}>Took {total}</span>
        {a && b ? (
          <span className={s.range}>
            {a} – {b}
          </span>
        ) : null}
      </div>
      <div className={s.track}>
        {segments.map((g, i) => {
          const title = `${g.label}: ${g.duration}`;
          return (
            <span
              key={`${g.kind}:${i}`}
              className={cx(
                s.band,
                s[g.kind],
                i === 0 && s.first,
                i === segments.length - 1 && s.last,
              )}
              style={place(g.from, g.width)}
              title={title}
              role="img"
              aria-label={title}
              data-phase={g.kind}
            />
          );
        })}
        {events.map((e, i) => {
          const at = whenText(e.at);
          const title = at ? `${e.text} · ${at}` : e.text;
          return (
            <i
              key={`${e.kind}:${i}`}
              className={cx(s.mark, s[e.kind])}
              style={place(e.position)}
              title={title}
              role="img"
              aria-label={title}
              data-mark={e.kind}
            />
          );
        })}
      </div>
      <div className={s.legend}>
        {totals.map((t, i) => (
          <span key={`${t.kind}:${i}`} className={s.key}>
            <span className={cx(s.swatch, s[t.kind])} aria-hidden="true" />
            {t.label} {t.duration}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * The timeline while its threads are read: the same three rows (total and range, the track, the
 * legend) as shimmering bars, so the card does not jump when the phases come.
 */
export function PhaseTimelineSkeleton() {
  return (
    <div
      className={s.root}
      role="status"
      aria-label="Reading the timeline of the pull request"
      data-phases-loading=""
    >
      <div className={s.head}>
        <Skeleton width="calc(var(--space-1) * 16)" height="var(--space-2)" className={s.skel} />
        <Skeleton width="calc(var(--space-1) * 24)" height="var(--space-2)" className={s.skel} />
      </div>
      <Skeleton height="var(--space-1\\.5)" className={s.skelTrack} />
      <div className={s.legend}>
        {/* Four keys: they wrap to two rows at 300 px, as the real legend of a reviewed PR does. */}
        <Skeleton width="calc(var(--space-1) * 19)" height="var(--space-2)" className={s.skel} />
        <Skeleton width="calc(var(--space-1) * 19)" height="var(--space-2)" className={s.skel} />
        <Skeleton width="calc(var(--space-1) * 19)" height="var(--space-2)" className={s.skel} />
        <Skeleton width="calc(var(--space-1) * 19)" height="var(--space-2)" className={s.skel} />
      </div>
    </div>
  );
}
