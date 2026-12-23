import type { CSSProperties } from "react";
import type { SprintCellSprint } from "../../../core/board/sprintRows.ts";
import type { TimeScale } from "../../../core/board/timeScale.ts";
import type { Day } from "../../../core/planner/dates.ts";
import { GAP_TEXT_MIN } from "../BoardAxis/cellText.ts";
import { NowLine } from "../BoardAxis/NowLine.tsx";
import s from "./BoardGrid.module.css";

/** A row of the board: where it is and its own sprints (its team's). */
export interface GridRowBand {
  top: number;
  /** Px; none: down to the bottom of the grid (a row whose height the board does not know). */
  height?: number;
  /** The row's sprint lines, projected hatching and "No sprint" gaps are drawn here only. None: the time lines only. */
  sprints?: readonly SprintCellSprint[];
}

/** Days `[from, to)` tinted over the whole grid: weekends, a team's days off. */
export interface GridBand {
  from: Day;
  to: Day;
}

/** A person's days off: hatched over the rows the board names. */
export interface GridDaysOff {
  top: number;
  /** Px; none: down to the bottom of the grid (a section whose height the board does not know). */
  height?: number;
  from: Day;
  to: Day;
  title: string;
}

export interface BoardGridProps {
  scale: TimeScale;
  /** Px; by default the grid fills its parent. */
  height?: number;
  rowsBands?: readonly GridRowBand[];
  /** The band down the current sprint of each row. */
  currentSprint?: boolean;
  /** Weekends and team days off: drawn at day precision only. */
  bands?: readonly GridBand[];
  personDaysOff?: readonly GridDaysOff[];
  /** The user's local day: its column is tinted at day precision. */
  today?: Day;
  /** Where now is (`nowPosition`): the line continues down the lanes. */
  now?: number;
  /** The line is above the cards, not behind them. */
  nowOverCards?: boolean;
  /** Draw only what is inside these px of the days (the planner's render window). */
  window?: readonly [number, number];
}

/** The days a gap covers: between the end of what is drawn so far and the next sprint's start. */
function gapsOf(sprints: readonly SprintCellSprint[]): { from: Day; to: Day }[] {
  const sorted = [...sprints].sort((a, b) => a.from - b.from);
  const gaps: { from: Day; to: Day }[] = [];
  let covered = Number.NEGATIVE_INFINITY;
  for (const cell of sorted) {
    if (Number.isFinite(covered) && cell.from > covered)
      gaps.push({ from: covered, to: cell.from });
    covered = Math.max(covered, cell.to);
  }
  return gaps;
}

/**
 * The one background grid of every board (058), on the axis's scale: a faint line per day (day precision), a
 * stronger one per week or month, and per row its own sprints (start lines, hatching on projected ones, gaps).
 */
export function BoardGrid({
  scale,
  height,
  rowsBands = [],
  currentSprint = false,
  bands = [],
  personDaysOff = [],
  today,
  now,
  nowOverCards = false,
  window,
}: BoardGridProps) {
  const { precision } = scale;
  const x = (position: number): number => scale.x(position);
  const inside = (left: number, right: number): boolean =>
    window === undefined || (right >= window[0] && left <= window[1]);
  const style = {
    "--day-w": `${String(scale.pxPerDay)}px`,
    ...(height === undefined ? {} : { height }),
    width: scale.width,
  } as CSSProperties;
  const first = scale.days[0]?.day;
  const last = scale.days.at(-1)?.day;
  const showToday =
    precision === "day" &&
    today !== undefined &&
    first !== undefined &&
    last !== undefined &&
    today >= first &&
    today <= last;

  return (
    <div className={s.grid} style={style} aria-hidden="true">
      {precision === "day" && <span className={s.days} />}
      {precision === "day" &&
        bands
          .filter((b) => inside(x(b.from), x(b.to)))
          .map((b) => (
            <span
              key={`${String(b.from)}|${String(b.to)}`}
              className={s.band}
              style={{ left: x(b.from), width: x(b.to) - x(b.from) }}
              data-grid-band=""
            />
          ))}
      {showToday && (
        <span className={s.today} style={{ left: x(today), width: x(today + 1) - x(today) }} />
      )}
      {scale.lines
        .filter((line) => line.kind !== "day" && inside(line.x, line.x))
        .map((line) => (
          <span key={line.x} className={s.line} style={{ left: line.x }} />
        ))}
      {rowsBands.map((row) => (
        <div key={row.top} className={s.row} style={{ top: row.top, height: row.height }}>
          {(row.sprints ?? []).map((cell) => {
            const left = x(cell.from);
            const width = x(cell.to) - left;
            if (width <= 0 || !inside(left, left + width)) return null;
            return (
              <span key={`${String(cell.from)}|${String(cell.to)}|${cell.label}`}>
                {currentSprint && cell.current && (
                  <span className={s.current} style={{ left, width }} />
                )}
                {cell.projected && <span className={s.projected} style={{ left, width }} />}
                {left > 0 && <span className={s.start} style={{ left }} />}
              </span>
            );
          })}
          {gapsOf(row.sprints ?? []).map((gap) => {
            // Inside the grid: a gap that runs past it keeps its label in the part that shows.
            const left = Math.max(0, x(gap.from));
            const width = Math.min(scale.width, x(gap.to)) - left;
            if (width <= 0 || !inside(left, left + width)) return null;
            return (
              <span key={`gap|${String(gap.from)}`} className={s.gap} style={{ left, width }}>
                {width >= GAP_TEXT_MIN ? "No sprint" : ""}
              </span>
            );
          })}
        </div>
      ))}
      {personDaysOff
        .filter((off) => inside(x(off.from), x(off.to)))
        .map((off) => (
          <span
            key={`${String(off.top)}|${String(off.from)}`}
            className={s.off}
            style={{
              top: off.top,
              ...(off.height === undefined ? {} : { height: off.height }),
              left: x(off.from),
              width: x(off.to) - x(off.from),
            }}
            title={off.title}
            data-days-off=""
          />
        ))}
      {now !== undefined &&
        first !== undefined &&
        last !== undefined &&
        now >= first &&
        now < last + 1 && <NowLine x={x(now)} overCards={nowOverCards} />}
    </div>
  );
}
