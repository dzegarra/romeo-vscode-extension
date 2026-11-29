import { useState } from "react";
import type { Axis, AxisDay, DayOffSpan, OffPerson } from "../../../core/timeline/types.ts";
import { useMyKey, usePhoto } from "../../avatars.tsx";
import { cx } from "../cx.ts";
import { Avatar } from "../Avatar/Avatar.tsx";
import { DEFAULT_DAY_WIDTH, dayX, daySpan, daysWidth, gridVars } from "./grid.ts";
import styles from "./TimelineAxis.module.css";

export { DEFAULT_DAY_WIDTH, dayX, daySpan, daysWidth, gridVars } from "./grid.ts";

export interface TimelineAxisProps {
  axis: Axis;
  /** Width of one day in px (zoom). */
  dayWidth?: number;
  /**
   * "team": reserve the strip above the brackets for the avatars of who is off (015 US4); its
   * height is there from the first draw, so days off arriving later move nothing. "mine": no
   * strip and no change of 014's layout, only the mark "OFF" hanging on the user's days off.
   * Unset: nothing.
   */
  off?: "mine" | "team";
}

/** Height of the who-is-off strip: a 20 px avatar (`--avatar-sm`) and its 1.5 px separation line. */
const STRIP = 28;
/** Most avatars drawn above one day; the rest is "+N". */
export const OFF_AVATARS = 3;

/**
 * How many avatars fit above one day of this width: 20 px circles overlapping by 2 px (the initials stay readable), and the
 * "+N" pill (16 px; 22 px from +10) when somebody is left out. 0: only the pill, with the count (a very narrow day).
 */
export function offAvatarsFit(total: number, dayWidth: number): number {
  const width = (k: number, pill: number): number =>
    4 + 20 + 18 * (k - 1) + (pill > 0 ? pill - 2 : 0);
  if (total <= OFF_AVATARS && width(total, 0) <= dayWidth) return total;
  for (let k = Math.min(OFF_AVATARS, total - 1); k >= 1; k--) {
    if (width(k, total - k >= 10 ? 22 : 16) <= dayWidth) return k;
  }
  return 0;
}

/** "Off on We 4: Ana, You": the others by name, the user last. */
export function offTitle(label: string, people: readonly OffPerson[]): string {
  const names = [
    ...people.filter((p) => !p.you).map((p) => p.name),
    ...(people.some((p) => p.you) ? ["You"] : []),
  ];
  return `Off on ${label}: ${names.join(", ")}`;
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

/** Above the days: who is off on each (015 US4; TIMELINE-60, TIMELINE-62). */
function OffStrip({ days, dayWidth }: { days: readonly AxisDay[]; dayWidth: number }) {
  return (
    <div className={styles.strip} style={{ height: STRIP }} data-off-strip="team">
      {days.map((d, i) => {
        const people = d.off;
        if (!people || people.length === 0) return null;
        const title = offTitle(d.label, people);
        return (
          <span
            key={d.date}
            className={styles.offCell}
            style={daySpan(i, i + 1)}
            data-off-day={d.date}
          >
            <OffAvatars people={people} dayWidth={dayWidth} title={title} />
          </span>
        );
      })}
    </div>
  );
}

/**
 * The user, off: the amber ring in place of the accent one, in the same 20 px box. With a photo it
 * is drawn inside the ring and the box has the separation line of the other avatars (it stays
 * apart from the one under it); without one (or when it cannot be drawn), today's amber "Y".
 */
function YouOff() {
  const photo = usePhoto(useMyKey());
  const [failed, setFailed] = useState<string>();
  const shown = photo !== undefined && photo !== failed ? photo : undefined;
  return (
    <span className={cx(styles.me, shown && styles.mePhoto)}>
      {shown ? (
        <img className={styles.meImg} src={shown} alt="" onError={() => setFailed(shown)} />
      ) : (
        "Y"
      )}
    </span>
  );
}

/** The avatars of who is off on a day: the user (amber ring) first, then by name, `+N` after three. */
function OffAvatars({
  people,
  dayWidth,
  title,
}: {
  people: readonly OffPerson[];
  dayWidth: number;
  title: string;
}) {
  const ordered = [...people.filter((p) => p.you), ...people.filter((p) => !p.you)];
  const shown = offAvatarsFit(ordered.length, dayWidth);
  const left = ordered.length - shown;
  const seen = new Map<string, number>();
  return (
    <span className={styles.offs} title={title} role="img" aria-label={title}>
      {ordered.slice(0, shown).map((p) => {
        if (p.you) return <YouOff key="you" />;
        // By key; else by name, and the n-th of a name without a key is its own (React keys are unique).
        const key = p.personKey
          ? `k:${p.personKey}`
          : `n:${p.name}:${String(seen.set(p.name, (seen.get(p.name) ?? 0) + 1).get(p.name))}`;
        return (
          <span key={key} className={styles.av}>
            <Avatar name={p.name} person={p.personKey} size="sm" />
          </span>
        );
      })}
      {left > 0 && (
        <span className={cx(styles.more, left >= 10 && styles.wide)}>
          {shown === 0 ? left : `+${String(left)}`}
        </span>
      )}
    </span>
  );
}

/**
 * The hatch over the rows on a person's days off (015 US4): stripes the other way than the gap
 * days, the pointer going through. Sits `position: absolute` over the lane area of a relative
 * parent (the page's body, or a person's rows); `--off-bottom` leaves room under the last row.
 */
export function DaysOffLayer({ spans }: { spans: readonly DayOffSpan[] }) {
  if (spans.length === 0) return null;
  return (
    <div className={styles.offLayer} aria-hidden="true" data-days-off-layer="">
      {spans.map((sp) => (
        <span
          key={sp.from}
          className={styles.offHatch}
          style={daySpan(sp.from, sp.to)}
          data-days-off=""
        />
      ))}
    </div>
  );
}

/** The moment now: a 2 px line down the body of the grid. */
export function NowLine({ at }: { at: number }) {
  return <span className={styles.nowLine} style={{ left: dayX(at) }} aria-hidden="true" />;
}

/** Brackets (one lane each, stacked), the days and the NOW label. Width: days x `--day-width`. */
export function TimelineAxis({ axis, dayWidth = DEFAULT_DAY_WIDTH, off }: TimelineAxisProps) {
  const dense = dayWidth < DENSE_BELOW;
  const lanes = axis.brackets.reduce((n, b) => Math.max(n, b.lane + 1), 0);
  return (
    <div
      className={styles.axis}
      style={{ ...gridVars(dayWidth, axis.days.length), width: daysWidth }}
    >
      {off === "team" && <OffStrip days={axis.days} dayWidth={dayWidth} />}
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
        {off === "mine" &&
          axis.days.map((d, i) =>
            d.off && !d.dayOff ? (
              <span
                key={`off${d.date}`}
                className={`${styles.offMark} ${d.today ? styles.offMarkTop : ""}`}
                style={{ left: dayX(i + 0.5) }}
                title={`Off on ${d.label}`}
                data-off-mark={d.date}
              >
                OFF
              </span>
            ) : null,
          )}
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
