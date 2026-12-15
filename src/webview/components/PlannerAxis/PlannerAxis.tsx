import type { CSSProperties } from "react";
import type { Cadence } from "../../../core/planner/cadences.ts";
import { weekdayOf, workingDaysBetween, type Day } from "../../../core/planner/dates.ts";
import { dayX, isEagle, LABEL_W } from "../../../core/planner/geometry.ts";
import { cadenceSlots, type SprintSlot } from "../../../core/planner/slots.ts";
import { cx } from "../cx.ts";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import { NowLine } from "./NowLine.tsx";
import s from "./PlannerAxis.module.css";

export interface PlannerAxisProps {
  /** One header row per cadence, the first planner team's first. */
  cadences: readonly Cadence[];
  /** The days of the release, inclusive. */
  releaseStart: Day;
  releaseEnd: Day;
  /** Zoom: below 80 is the eagle view (short names, months only). */
  pxPerWeek: number;
  /** The user's local day; the current sprint and the today line follow it. */
  today?: Day;
  /** The palette index of a team (`romeo-azdo.teams.colors` is applied by the caller); by default from its name. */
  colours?: Readonly<Record<string, number>>;
  /** Left of the date row: "4 teams". */
  summary?: string;
  /** Text after a cadence's badges ("Team A · 2 weeks"); none: the badges only. */
  cadenceText?: (cadence: Cadence) => string | undefined;
  /** Badges at the right of the label column, next to the sprint names (the Members capacity view); by default at the left. */
  badgesEnd?: boolean;
  /** Leave out the month label that today's chip would cover (the Members capacity view). */
  clearToday?: boolean;
  /** The width of the label column, px (default `LABEL_W`). */
  labelWidth?: number;
  /** End each sprint's header on its last day, not across the weekend after it (the Members capacity view, where days matter). */
  exactEnds?: boolean;
  /** A drag is over a lane (032 T027): the header of that team's cadence that holds `day` turns blue, or red when refused; a gap there turns red. */
  drop?: AxisDrop | readonly AxisDrop[];
}

/** The part of a drop the header rows show. */
export interface AxisDrop {
  team: string;
  day: Day;
  refused: boolean;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_MS = 86_400_000;
const parts = (day: Day) => {
  const d = new Date(day * DAY_MS);
  return { m: d.getUTCMonth(), d: d.getUTCDate(), y: d.getUTCFullYear() };
};
export const monthDay = (day: Day): string =>
  `${MONTHS[parts(day).m] ?? ""} ${String(parts(day).d)}`;

/** "Nov 16 – 27", or "Nov 30 – Dec 11" over two months. */
export function rangeText(start: Day, end: Day): string {
  const a = parts(start);
  const b = parts(end);
  return a.m === b.m && a.y === b.y
    ? `${monthDay(start)} – ${String(b.d)}`
    : `${monthDay(start)} – ${monthDay(end)}`;
}

/** "S41" for "Sprint 41"; a name with no number stays whole. */
export function shortName(label: string): string {
  const m = /^.*?(\d+)\s*$/.exec(label);
  return m ? `S${m[1] ?? ""}` : label;
}

type Box = SprintSlot;

/** Room a month label takes: about one character width each, and the space a week number needs */
const CHAR_W = 7;
/** The width of the today chip ("Dec 10"). */
const TODAY_CHIP_W = 52;
const MONDAY_ROOM = 16;

function Header({ box, left, width, eagle, current, drop }: HeaderProps) {
  const { sprint } = box;
  const range = rangeText(sprint.start, sprint.end);
  const title = sprint.projected
    ? `${sprint.label}, ${range}, projected`
    : `${sprint.label}, ${range}, ${String(workingDaysBetween(sprint.start, sprint.end))} working days`;
  return (
    <div
      className={cx(
        s.h,
        current && s.c,
        sprint.projected && s.p,
        sprint.projected && s.hatch,
        drop && (drop === "no" ? s.no : s.ok),
      )}
      title={title}
      style={{ left, width }}
    >
      <span className={s.t}>
        <span className={s.n}>{eagle ? shortName(sprint.label) : sprint.label}</span>
        {!eagle && <span>{range}</span>}
      </span>
      {eagle && <span className={cx(s.t, s.e)}>{monthDay(sprint.end)}</span>}
      <span className={s.k} />
    </div>
  );
}
interface HeaderProps {
  box: Box;
  left: number;
  width: number;
  eagle: boolean;
  current: boolean;
  /** A drag is over this header: blue, or red when refused. */
  drop?: "ok" | "no";
}

/** The sprint headers of each cadence and the thin date row under them. */
export function PlannerAxis({
  cadences,
  releaseStart,
  releaseEnd,
  pxPerWeek,
  today,
  colours,
  summary,
  cadenceText,
  clearToday,
  badgesEnd = false,
  drop,
  labelWidth = LABEL_W,
  exactEnds = false,
}: PlannerAxisProps) {
  const eagle = isEagle(pxPerWeek);
  const x = (day: Day) => dayX(day, releaseStart, pxPerWeek);
  const end = releaseEnd + 1;
  const daysW = x(end);
  const root = { "--label-width": `${String(labelWidth)}px`, "--days-width": `${String(daysW)}px` };

  return (
    <div className={s.axis} style={root as CSSProperties}>
      {cadences.map((cadence) => {
        const list = cadenceSlots(cadence.sprints).slots;
        const drops = drop === undefined ? [] : "team" in drop ? [drop] : drop;
        const overs = drops.filter((d) => cadence.teams.includes(d.team));
        const holdsOf = (from: Day, to: Day) => overs.find((d) => d.day >= from && d.day < to);
        const holds = (from: Day, to: Day): boolean => holdsOf(from, to) !== undefined;
        return (
          <div key={cadence.key} className={cx(s.row, s.hr, eagle && s.he)}>
            <div className={cx(s.lb, badgesEnd && s.lbEnd)}>
              {cadence.teams.map((name) => (
                <TeamBadge
                  key={name}
                  name={name}
                  {...(colours?.[name] !== undefined ? { colour: colours[name] } : {})}
                />
              ))}
              {cadenceText?.(cadence) && (
                <span className={s.cadenceText}>{cadenceText(cadence)}</span>
              )}
            </div>
            <div className={s.dy}>
              {list.map((box, i) => {
                const left = Math.max(0, x(box.from));
                const slotRight = Math.min(daysW, x(box.to));
                const right = exactEnds ? Math.min(slotRight, x(box.sprint.end + 1)) : slotRight;
                if (right <= left) return null;
                const current = today !== undefined && today >= box.from && today < box.to;
                const next = list[i + 1];
                // The weekend after a sprint is not a gap: the gap starts where the slot ends
                const gapW = next ? x(next.from) - slotRight : 0;
                return (
                  <span key={`${String(box.sprint.start)}`}>
                    <Header
                      box={box}
                      left={left}
                      width={right - left}
                      eagle={eagle}
                      current={current}
                      {...(holdsOf(box.from, box.to)
                        ? {
                            drop: holdsOf(box.from, box.to)?.refused
                              ? ("no" as const)
                              : ("ok" as const),
                          }
                        : {})}
                    />
                    {gapW > 0 && (
                      <span
                        className={cx(s.gs, holds(box.to, next?.from ?? box.to) && s.no)}
                        style={{ left: slotRight, width: gapW }}
                      >
                        {gapW >= 80 ? "No sprint" : ""}
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
          </div>
        );
      })}
      <div className={cx(s.row, s.date)}>
        <div className={s.lb}>{summary}</div>
        <AxisDates
          releaseStart={releaseStart}
          releaseEnd={releaseEnd}
          pxPerWeek={pxPerWeek}
          {...(today === undefined ? {} : { today })}
          {...(clearToday ? { clearToday } : {})}
        />
      </div>
    </div>
  );
}

export interface AxisDatesProps {
  releaseStart: Day;
  releaseEnd: Day;
  pxPerWeek: number;
  today?: Day;
  /** The day of each Monday under the months (the Release planner); the Capacity planner leaves them out. */
  mondays?: boolean;
  /** Leave out the month label that today's chip would cover (the Capacity planner's Members view). */
  clearToday?: boolean;
}

/** The days of the date row: months (year on the first and on January), Mondays, today's chip and the Now line. */
export function AxisDates({
  releaseStart,
  releaseEnd,
  pxPerWeek,
  today,
  mondays: withMondays = true,
  clearToday = false,
}: AxisDatesProps) {
  const eagle = isEagle(pxPerWeek);
  const x = (day: Day) => dayX(day, releaseStart, pxPerWeek);
  const end = releaseEnd + 1;
  const root = { "--days-width": `${String(x(end))}px` };
  // Months: the release's first month at the left edge, then each 1st; the year on the first and on January.
  const months: { left: number; text: string }[] = [];
  for (let day = releaseStart; day < end; day++) {
    const p = parts(day);
    if (day === releaseStart || p.d === 1) {
      const text =
        day === releaseStart || p.m === 0
          ? `${MONTHS[p.m] ?? ""} ${String(p.y)}`
          : (MONTHS[p.m] ?? "");
      months.push({ left: Math.max(0, x(day)), text });
    }
  }
  const mondays: Day[] = [];
  if (!eagle && withMondays)
    for (let day = releaseStart + 1; day < end; day++) {
      if (weekdayOf(day) !== 1) continue;
      // A tick and number under a month label would overlap it: skip them
      const mx = x(day);
      const hidden = months.some(
        (mo) => mx >= mo.left - MONDAY_ROOM && mx < mo.left + mo.text.length * CHAR_W + MONDAY_ROOM,
      );
      if (!hidden) mondays.push(day);
    }
  const showToday = today !== undefined && today >= releaseStart && today < end;
  // The chip is centred on today and about "Dec 10" wide: a month label starting inside it would be cut.
  const chipLeft = showToday ? x(today + 0.5) - TODAY_CHIP_W / 2 : 0;
  const chipRight = chipLeft + TODAY_CHIP_W;
  const clearOfToday = (mo: { left: number; text: string }): boolean =>
    !(
      clearToday &&
      showToday &&
      mo.left < chipRight &&
      mo.left + mo.text.length * CHAR_W > chipLeft
    );

  return (
    <div className={s.dy} style={root as CSSProperties}>
      {months.filter(clearOfToday).map((mo) => (
        <span key={mo.left} className={s.mo} style={{ left: mo.left }}>
          {mo.text}
        </span>
      ))}
      {mondays.map((day) => (
        <span key={day}>
          <span className={s.wk} style={{ left: x(day) }} />
          <span className={s.wn} style={{ left: x(day) }}>
            {parts(day).d}
          </span>
        </span>
      ))}
      {showToday && <NowLine x={x(today + 0.5)} />}
      {showToday && (
        <span className={s.td} style={{ left: x(today + 0.5) }}>
          {monthDay(today)}
        </span>
      )}
    </div>
  );
}
