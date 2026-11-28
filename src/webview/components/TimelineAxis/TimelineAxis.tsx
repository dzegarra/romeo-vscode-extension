import type { Axis, AxisDay } from "../../../core/timeline/types.ts";
import { DEFAULT_DAY_WIDTH, dayX, daySpan, daysWidth, gridVars } from "./grid.ts";
import styles from "./TimelineAxis.module.css";

export { DEFAULT_DAY_WIDTH, dayX, daySpan, daysWidth, gridVars } from "./grid.ts";

export interface TimelineAxisProps {
  axis: Axis;
  /** Width of one day in px (zoom). */
  dayWidth?: number;
}

/** Days narrower than this show a label only at the start of a week. */
const DENSE_BELOW = 40;
const LANE = 24;

const dateText = (iso: string): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

/** Working days from today to the end of a bracket, today included. */
function daysLeft(axis: Axis, to: number): number | undefined {
  if (axis.now === undefined) return undefined;
  return axis.days.slice(Math.floor(axis.now), to).filter((d) => !d.dayOff).length;
}

/** Runs of neighbouring days that satisfy `pick`, as `[from, to)`. */
function runs(days: readonly AxisDay[], pick: (d: AxisDay) => boolean): [number, number][] {
  const out: [number, number][] = [];
  days.forEach((d, i) => {
    if (!pick(d)) return;
    const last = out.at(-1);
    if (last && last[1] === i) last[1] = i + 1;
    else out.push([i, i + 1]);
  });
  return out;
}

/** The moment now: a 2 px line down the body of the grid. */
export function NowLine({ at }: { at: number }) {
  return <span className={styles.nowLine} style={{ left: dayX(at) }} aria-hidden="true" />;
}

/** Brackets (one lane each, stacked), the days and the NOW label. Width: days x `--day-width`. */
export function TimelineAxis({ axis, dayWidth = DEFAULT_DAY_WIDTH }: TimelineAxisProps) {
  const dense = dayWidth < DENSE_BELOW;
  const lanes = axis.brackets.reduce((n, b) => Math.max(n, b.lane + 1), 0);
  return (
    <div
      className={styles.axis}
      style={{ ...gridVars(dayWidth, axis.days.length), width: daysWidth }}
    >
      {lanes > 0 && (
        <div className={styles.bands} style={{ height: lanes * LANE + 4 }}>
          {axis.brackets.map((b) => {
            const first = axis.days[b.from]?.date;
            const last = axis.days[b.to - 1]?.date;
            const dates = first && last ? `${dateText(first)} – ${dateText(last)}` : "";
            const left = b.current ? daysLeft(axis, b.to) : undefined;
            const leftText =
              left === undefined ? "" : `${String(left)} ${left === 1 ? "day" : "days"} left`;
            const detail = [dates, leftText].filter(Boolean).join(" · ");
            return (
              <span
                key={b.iterationId}
                className={`${styles.bracket} ${b.current ? styles.current : ""}`}
                style={{ ...daySpan(b.from, b.to), top: 3 + b.lane * LANE }}
                title={`${b.name} · ${detail}`}
              >
                <span className={styles.text}>
                  <span className={styles.name}>{b.name}</span>
                  <span className={styles.dates}>{detail}</span>
                </span>
                <span className={styles.line} aria-hidden="true" />
              </span>
            );
          })}
        </div>
      )}
      <div className={styles.days}>
        {axis.days.map((d, i) => {
          const hidden = d.gap || (dense && !d.weekStart && i > 0);
          return (
            <span
              key={d.date}
              className={[
                styles.day,
                d.weekStart ? styles.week : "",
                d.today ? styles.today : "",
                d.before || d.after ? styles.margin : "",
                d.dayOff ? styles.off : "",
                dense ? styles.dense : "",
              ].join(" ")}
            >
              {hidden ? "" : d.label}
            </span>
          );
        })}
        {axis.now !== undefined && (
          <span className={styles.nowLabel} style={{ left: dayX(axis.now) }}>
            NOW
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * The body behind the rows: day and week separators, the day off columns, the hatched gap and
 * margin days, today's column and the now line. Sits `position: absolute` in a relative body.
 */
export function TimelineGrid({ axis, dayWidth = DEFAULT_DAY_WIDTH }: TimelineAxisProps) {
  const vars = { ...gridVars(dayWidth, axis.days.length), width: daysWidth };
  return (
    <>
      <div className={styles.grid} style={vars} aria-hidden="true">
        {runs(axis.days, (d) => d.dayOff === true).map(([a, b]) => (
          <span key={`off${String(a)}`} className={styles.dayOff} style={daySpan(a, b)} />
        ))}
        {axis.days.map((d, i) =>
          i === 0 ? null : (
            <span
              key={d.date}
              className={d.weekStart ? styles.weekSep : styles.daySep}
              style={{ left: dayX(i) }}
            />
          ),
        )}
        {runs(axis.days, (d) => d.today).map(([a, b]) => (
          <span key="today" className={styles.todayCol} style={daySpan(a, b)} />
        ))}
        {runs(axis.days, (d) => d.gap || d.after).map(([a, b]) => (
          <span key={`gap${String(a)}`} className={styles.hatch} style={daySpan(a, b)} />
        ))}
      </div>
      {axis.now !== undefined && (
        <div className={styles.nowLayer} style={vars} aria-hidden="true">
          <NowLine at={axis.now} />
        </div>
      )}
    </>
  );
}
