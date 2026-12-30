import { useLayoutEffect, useMemo, useRef, type CSSProperties, type ReactNode } from "react";
import { monthDay, rangeText } from "../../../core/board/dateText.ts";
import type { SprintCell, SprintCellSprint, SprintRow } from "../../../core/board/sprintRows.ts";
import type { Precision, TimeScale } from "../../../core/board/timeScale.ts";
import { workingDaysBetween, type Day } from "../../../core/planner/dates.ts";
import { cx } from "../cx.ts";
import { Spinner } from "../Spinner/Spinner.tsx";
import s from "./BoardAxis.module.css";
import { cellText, daysLeftText, GAP_TEXT_MIN } from "./cellText.ts";
import { CHAR_W, CHIP_PAD, monthOf, pinLabels, placeLabels, withMonth } from "./labelPlacement.ts";
import { NowLine } from "./NowLine.tsx";

/** Height of a lane of sprint cells (`--row`), px. */
export const AXIS_ROW_H = 28;
/** A lane at month precision: the short name over the end day, px. */
export const AXIS_ROW_TALL_H = 48;
/** The date row (`--space-6`), px. */
export const AXIS_DATE_H = 24;

export type AxisTone = "ok" | "no";

/** A range of days `[from, to)` the axis draws; a `mark` is one day. */
export type AxisRange =
  /** Weekends, a team's days off: tinted in the date row, at day precision only. */
  | { kind: "band"; from: Day; to: Day; title?: string }
  /** A label at a day of the date row: "OFF", "Release ends". */
  | { kind: "mark"; day: Day; text: string; title?: string }
  /** The cells of a row (`SprintRow.key`) the range touches turn blue (`ok`) or red (`no`): a drag over them. A gap too. */
  | { kind: "highlight"; row: string; from: Day; to: Day; tone: AxisTone }
  /** The sprint cells of a row the range touches are being created: no hatch, a solid bracket, the name and a spinner. */
  | { kind: "creating"; row: string; from: Day; to: Day }
  /** An extra row under the sprint rows: `render` draws what is in the range, given its box. */
  | {
      kind: "custom";
      key: string;
      from: Day;
      to: Day;
      render: (box: { x: number; width: number }) => ReactNode;
    };

export interface BoardAxisProps {
  scale: TimeScale;
  /** From `buildSprintRows` or `rowsOfCadences`; the axis only draws them. */
  rows: readonly SprintRow[];
  /** Width of the board's label column: the slots at the left of each row are this wide. */
  labelWidth: number;
  /** Pinned content at the left of a sprint row (team badges). */
  rowSlot?: (row: SprintRow) => ReactNode;
  /** Pinned content at the left of the date row ("4 teams"). */
  dateSlot?: ReactNode;
  /** The user's local day: the current chip and (day precision) the tinted column. */
  today?: Day;
  /** Where now is (`nowPosition`): the line. */
  now?: number;
  ranges?: readonly AxisRange[];
  /**
   * A control of a board over a sprint cell (a button that covers it). On hover and focus the cell's `mark` takes the
   * place of its dates, beside the name; with `busy`, always. `title` replaces the tooltip. Undefined: the cell as usual.
   */
  cellAction?: (row: SprintRow, cell: SprintCellSprint) => CellAction | undefined;
}

export interface CellAction {
  content?: ReactNode;
  mark: ReactNode;
  busy?: boolean;
  title?: string;
}

/** Room the spinner of a creating cell takes from its name, px. */
const SPIN_W = 20;

/** Height of a lane of sprint cells at a precision. */
export const laneHeight = (precision: Precision): number =>
  precision === "month" ? AXIS_ROW_TALL_H : AXIS_ROW_H;

/** Height of the axis (what a board makes its sticky strip): the lanes of every row, a custom row if any, the date row. */
export function boardAxisHeight(
  rows: readonly SprintRow[],
  precision: Precision,
  opts: { custom?: boolean } = {},
): number {
  const lanes = rows.reduce((n, row) => n + Math.max(1, row.lanes.length), 0);
  return lanes * laneHeight(precision) + (opts.custom ? AXIS_ROW_H : 0) + AXIS_DATE_H;
}

const overlaps = (a: { from: Day; to: Day }, b: { from: Day; to: Day }): boolean =>
  a.from < b.to && b.from < a.to;

function Cell({
  cell,
  left,
  width,
  today,
  tall,
  tone,
  creating,
  action,
}: {
  cell: SprintCellSprint;
  left: number;
  width: number;
  today: Day | undefined;
  tall: boolean;
  tone: AxisTone | undefined;
  creating: boolean;
  action: CellAction | undefined;
}) {
  const range = rangeText(cell.start, cell.end);
  const title = cell.projected
    ? `${cell.label}, ${range}, projected`
    : `${cell.label}, ${range}, ${String(cell.workingDays)} working days`;
  const daysLeft = cell.current && today !== undefined ? workingDaysBetween(today, cell.end) : 0;
  const text = cellText(cell, width, {
    tall,
    ...(daysLeft > 0 ? { left: daysLeftText(daysLeft) } : {}),
  });
  const short = text.short !== undefined;
  const made = creating ? cellText(cell, width - SPIN_W, { tall }) : undefined;
  return (
    <div
      className={cx(
        s.h,
        cell.current && s.c,
        cell.projected && !creating && s.p,
        cell.projected && !creating && s.hatch,
        action && s.a,
        action?.busy && s.busy,
        tone && s[tone],
      )}
      title={action?.title ?? title}
      {...(tone ? { "data-tone": tone } : {})}
      style={{ left, width }}
    >
      {made ? (
        <span className={s.t}>
          <span className={s.n}>{made.name ?? made.short}</span>
          <span className={s.sp}>
            <Spinner size={12} label={`Creating ${cell.label || "the sprint"}`} />
          </span>
        </span>
      ) : (
        <span className={cx(s.t, text.stacked && s.stack)}>
          {text.name !== undefined && <span className={s.n}>{text.name}</span>}
          {short && <span className={s.n}>{text.short}</span>}
          {text.range !== undefined && <span>{text.range}</span>}
          {text.left !== undefined && <span>{text.left}</span>}
          {text.end !== undefined && <span className={s.e}>{text.end}</span>}
          {action && <span className={s.act}>{action.mark}</span>}
        </span>
      )}
      {action?.content}
      <span className={s.k} />
    </div>
  );
}

/**
 * The one axis of every board (058): a row of sprint cells per `SprintRow` (lanes stacked), an optional custom row
 * and the date row. The label column is the board's: each row has an empty pinned slot, `labelWidth` wide.
 */
export function BoardAxis({
  scale,
  rows,
  labelWidth,
  rowSlot,
  dateSlot,
  today,
  now,
  ranges = [],
  cellAction,
}: BoardAxisProps) {
  const { precision } = scale;
  const tall = precision === "month";
  const x = (position: number): number => scale.x(position);
  const first = scale.days[0]?.day;
  const last = scale.days.at(-1)?.day;
  const inScale = (day: number): boolean =>
    first !== undefined && last !== undefined && day >= first && day < last + 1;
  const root = {
    "--label-width": `${String(labelWidth)}px`,
    "--days-width": `${String(scale.width)}px`,
  } as CSSProperties;
  const highlights = ranges.filter((r) => r.kind === "highlight");
  const toneOf = (row: SprintRow, cell: SprintCell): AxisTone | undefined => {
    const hit = highlights.find((h) => h.row === row.key && overlaps(h, cell));
    return hit?.tone;
  };
  const creations = ranges.filter((r) => r.kind === "creating");
  const creatingOf = (row: SprintRow, cell: SprintCell): boolean =>
    creations.some((c) => c.row === row.key && overlaps(c, cell));
  const customs = ranges.filter((r) => r.kind === "custom");
  const dayBands = precision === "day" ? ranges.filter((r) => r.kind === "band") : [];
  const marks = ranges.filter((r) => r.kind === "mark");

  const showToday = today !== undefined && inScale(today);
  // The date row always shows the dates: a mark is a dashed tick at its day, its text the tooltip of the day's
  // label. None on today's day (today's chip is there).
  const onToday = (m: { day: Day }): boolean => showToday && m.day === today;
  const drawnMarks = marks.filter((m) => !onToday(m));
  const markTitle = (d: Day): string | undefined => {
    const on = drawnMarks.filter((m) => m.day === d).map((m) => m.title ?? m.text);
    return on.length ? on.join(" · ") : undefined;
  };
  // Today's chip: the date only ("Dec 2").
  const chipText = today === undefined ? "" : monthDay(today);
  // The chip sits on the now line (it moves through today with the working hours), else mid-today.
  const chipAt =
    today !== undefined && now !== undefined && now >= today && now <= today + 1
      ? now
      : (today ?? 0) + 0.5;
  const chipX = showToday ? x(chipAt) : 0;
  const chipHalf = (chipText.length * CHAR_W + CHIP_PAD) / 2;
  const labels = placeLabels(
    scale.labels,
    showToday && today !== undefined
      ? [{ x: chipX, left: chipX - chipHalf, right: chipX + chipHalf, month: monthOf(today) }]
      : [],
    scale.width,
  );
  const dyRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const placedKey = `${String(scale.width)}|${labels.map((l) => `${String(l.x)}${l.text}`).join("|")}`;
  const placed = useMemo(() => labels, [placedKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const dy = dyRef.current;
    const slot = slotRef.current;
    if (!dy || !slot) return;
    const els = Array.from(dy.querySelectorAll<HTMLElement>("[data-label]"));
    const apply = (): void => pinLabels(placed, els, slot, dy, scale.width);
    apply();
    window.addEventListener("scroll", apply, { capture: true, passive: true });
    window.addEventListener("resize", apply);
    return () => {
      window.removeEventListener("scroll", apply, { capture: true });
      window.removeEventListener("resize", apply);
    };
  }, [placed, scale.width]);

  return (
    <div className={s.axis} style={root}>
      {rows.map((row) => (
        <div key={row.key} className={s.row} data-row={row.key}>
          <div className={cx(s.lb, s.teams)} data-pinned="">
            {rowSlot?.(row)}
          </div>
          <div className={cx(s.dy, s.lanes)}>
            {(row.lanes.length === 0 ? [[]] : row.lanes).map((lane, i) => (
              <div key={i} className={s.lane} style={{ height: laneHeight(precision) }}>
                {lane.map((cell) => {
                  const left = Math.max(0, x(cell.from));
                  const right = Math.min(scale.width, x(cell.to));
                  if (right <= left) return null;
                  const key = `${cell.kind}|${String(cell.from)}|${String(cell.to)}`;
                  const tone = toneOf(row, cell);
                  if (cell.kind === "sprint") {
                    const creating = creatingOf(row, cell);
                    return (
                      <Cell
                        key={key}
                        cell={cell}
                        left={left}
                        width={right - left}
                        today={today}
                        tall={tall}
                        tone={tone}
                        creating={creating}
                        action={creating ? undefined : cellAction?.(row, cell)}
                      />
                    );
                  }
                  return (
                    <span
                      key={key}
                      className={cx(s.gs, tone && s[tone])}
                      {...(tone ? { "data-tone": tone } : {})}
                      style={{ left, width: right - left }}
                    >
                      {right - left >= GAP_TEXT_MIN ? "No sprint" : ""}
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      ))}
      {customs.length > 0 && (
        <div className={cx(s.row, s.custom)}>
          <div className={s.lb} data-pinned="" />
          <div className={s.dy}>
            {customs.map((c) => {
              const left = Math.max(0, x(c.from));
              const width = Math.min(scale.width, x(c.to)) - left;
              return width > 0 ? (
                <div key={c.key} className={s.cu} style={{ left, width }}>
                  {c.render({ x: left, width })}
                </div>
              ) : null;
            })}
          </div>
        </div>
      )}
      <div className={cx(s.row, s.date)}>
        <div ref={slotRef} className={s.lb} data-pinned="">
          {dateSlot}
        </div>
        <div ref={dyRef} className={s.dy}>
          {dayBands.map((b) => (
            <span
              key={`${String(b.from)}|${String(b.to)}`}
              className={s.band}
              style={{ left: x(b.from), width: x(b.to) - x(b.from) }}
              data-axis-band=""
              {...(b.title ? { title: b.title } : {})}
            />
          ))}
          {showToday && precision === "day" && (
            <span className={s.today} style={{ left: x(today), width: x(today + 1) - x(today) }} />
          )}
          {labels.map(({ label, x: left, text }) => (
            <span
              key={label.day}
              className={label.kind === "month" ? s.mo : s.wk}
              style={{ left }}
              data-label=""
              data-carry-text={withMonth(text, monthOf(label.day))}
              {...(markTitle(label.day) ? { title: markTitle(label.day) } : {})}
            >
              <span className={s.tx}>{text}</span>
            </span>
          ))}
          {drawnMarks.map((m) => (
            <span
              key={`${String(m.day)}|${m.text}`}
              className={s.mk}
              style={{ left: x(m.day) }}
              data-mark={m.text}
              data-day={m.day}
              title={m.title ?? m.text}
              aria-hidden
            />
          ))}
          {now !== undefined && inScale(now) && <NowLine x={x(now)} />}
          {showToday && (
            <span className={s.td} style={{ left: chipX }} data-today-chip="">
              {chipText}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
