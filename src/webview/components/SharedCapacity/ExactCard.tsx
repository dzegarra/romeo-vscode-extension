import { useContext, useId, useState } from "react";
import { weekdayOf, type Day } from "../../../core/planner/dates.ts";
import { workingDayList } from "../../../core/planner/people/memberEdits.ts";
import { Button } from "../Button/Button.tsx";
import { rangeText } from "../../../core/board/dateText.ts";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import { TextField } from "../TextField/TextField.tsx";
import { cx } from "../cx.ts";
import {
  exactHours,
  parseHours,
  type ExactRow,
  type ActivityInfo,
  type PersonRow,
  type Segment,
  type SprintBar,
} from "./model.ts";
import s from "./SharedCapacity.module.css";
import { EditorPopover } from "./EditorPopover.tsx";
import { TimeUnit, hText, infoOf } from "./shared.ts";

/** The exact-hours card's usual width, the most it widens to (a four-week sprint fits), the step between days in its chart, the room kept for the chart's
 * "8 h" label and what the card adds around the chart (its padding and border, the chart box's padding). */
const EXACT_W = 340;
const EXACT_MAX_W = 400;
const DAY_STEP = 14;
const LABEL_ROOM = 26;
const EXACT_CHROME = 2 * 12 + 2 + 2 * 8;

/** What an empty bar's card starts from: the hours of the person's latest earlier sprint in the lane that has some. */
export const prefillOf = (lane: readonly SprintBar[], bar: SprintBar): Segment[] | undefined =>
  bar.empty
    ? lane
        .filter((b) => b.start < bar.start && b.segments.some((g) => g.hours > 0))
        .sort((a, b) => b.start - a.start)[0]?.segments
    : undefined;

/**
 * The exact-hours card of a team sprint's bar (045/FR-008): every activity as a small field (typing adds it, empty or
 * 0 takes it out), the change against what the bar had, and the person's days of the sprint across all teams.
 * Save holds the whole list of the sprint, Cancel or Esc or a click outside closes without a change, Remove user takes
 * the person out of this sprint only. Nothing is written before Save changes.
 */
export function ExactCard({
  person,
  team,
  bar,
  prefill,
  activities,
  workingDays,
  target,
  left,
  span,
  onCancel,
  onRemove,
  onSave,
}: {
  person: PersonRow;
  team: string;
  bar: SprintBar;
  /** An empty bar's fields start from these hours (the previous sprint's); Save still writes them. */
  prefill?: readonly Segment[] | undefined;
  activities: readonly ActivityInfo[];
  workingDays: readonly string[] | undefined;
  target: number;
  /** The bar's place in its lane, in px. */
  left: number;
  span: number;
  onCancel: () => void;
  /** Remove user: the person leaves the team in this sprint only (held until Save changes, like every edit). */
  onRemove?: () => void;
  onSave: (hours: Record<string, number>) => void;
}) {
  const { short: u, long } = useContext(TimeUnit);
  const was = (key: string): number => bar.segments.find((g) => g.key === key)?.hours ?? 0;
  const fields = [
    ...activities.map((a) => ({ key: a.key, label: a.label })),
    ...[...bar.segments, ...(prefill ?? [])]
      .filter((g, i, all) => all.findIndex((o) => o.key === g.key) === i)
      .filter((g) => !activities.some((a) => a.key === g.key))
      .map((g) => ({ key: g.key, label: infoOf(activities, g.key).label })),
  ];
  // The fields start from what the bar has when the card opens; an empty bar's from the previous sprint's.
  const start = (key: string): number =>
    prefill ? (prefill.find((g) => g.key === key)?.hours ?? 0) : was(key);
  const opened = (): Record<string, string> =>
    Object.fromEntries(fields.map((f) => [f.key, start(f.key) > 0 ? hText(start(f.key)) : ""]));
  const [texts, setTexts] = useState<Record<string, string>>(opened);
  const title = useId();
  const rows: ExactRow[] = fields.map((f) => ({
    key: f.key,
    text: (texts[f.key] ?? "").trim() === "" ? "0" : (texts[f.key] ?? ""),
  }));
  const bad = (key: string): boolean =>
    parseHours((texts[key] ?? "").trim() === "" ? "0" : (texts[key] ?? "")) === undefined;
  const hours = exactHours(rows);
  const total = hours ? Object.values(hours).reduce((a, b) => a + b, 0) : 0;
  const days = workingDayList(bar.start, bar.end - 1, workingDays);
  const isOff = (d: Day): boolean =>
    person.off.some((o) => o.status !== "removed" && o.start <= d && d < o.end);
  const shown = days
    .filter((d) => !isOff(d))
    .map((d) => ({
      day: d,
      total: Math.max(
        0,
        (person.days.find((p) => p.day === d)?.total ?? 0) -
          bar.total +
          (hours ? total : bar.total),
      ),
    }));
  /** The week index of each shown day: a small gap between weeks in the chart. */
  const weekOf: number[] = [];
  let week = -1;
  let lastMonday: number | undefined;
  shown.forEach((d) => {
    const monday = d.day - ((weekdayOf(d.day) + 6) % 7);
    if (monday !== lastMonday) week += 1;
    lastMonday = monday;
    weekOf.push(week);
  });
  /** The chart is as wide as the sprint's days (a step each, a small gap between weeks) plus the target label;
   * a long sprint widens the card past its usual width up to its maximum, then the chart scrolls sideways. */
  const chartW =
    Math.round((shown.length + 0.4 * Math.max(0, weekOf[weekOf.length - 1] ?? 0)) * DAY_STEP) +
    LABEL_ROOM;
  const cardW = Math.min(EXACT_MAX_W, Math.max(EXACT_W, chartW + EXACT_CHROME));
  return (
    <EditorPopover
      left={left}
      span={span}
      width={cardW}
      labelledBy={title}
      className={s.exact}
      onCancel={onCancel}
      closeOutside
      onEnter={() => hours && onSave(hours)}
    >
      <div id={title} className={s.exactHead}>
        <TeamBadge name={team} />
        {bar.name}
        <span className={s.popSub}>
          {rangeText(bar.start, bar.end - 1)} · {person.name}
        </span>
      </div>
      <div className={s.fg}>
        {fields.map((f, i) => {
          const text = texts[f.key] ?? "";
          const edited =
            (hours?.[f.key] ?? 0) !== was(f.key) || (hours === undefined && bad(f.key));
          return (
            <label key={f.key}>
              <span>{f.label}</span>
              <TextField
                compact
                hideLabel
                label={`${f.label} ${long} per day`}
                className="w-14 font-mono data-[edited]:border-accent"
                data-edited={edited ? "" : undefined}
                inputMode="decimal"
                placeholder="–"
                value={text}
                aria-invalid={bad(f.key) || undefined}
                autoFocus={i === 0}
                onChange={(e) => setTexts((cur) => ({ ...cur, [f.key]: e.target.value }))}
              />
              <span className={s.was}>
                {edited ? (was(f.key) > 0 ? `was ${hText(was(f.key))}` : "was none") : ""}
              </span>
            </label>
          );
        })}
      </div>
      {hours === undefined && <div className={s.err}>Type a number from 0 to 24.</div>}
      <div className={s.sub}>
        {`Hours a day for ${team} in this sprint: `}
        <b className={s.fgv}>{hText(total)}</b>
        {Math.abs(total - bar.total) > 0.001 && ` (was ${hText(bar.total)})`}
      </div>
      <div className={s.dw}>
        <span className={s.sub}>{`${person.name}'s days in this sprint, all teams`}</span>
        <div className={s.dz}>
          <div
            className={s.mc}
            style={{ ["--target" as string]: target, width: chartW }}
            aria-hidden
          >
            <i className={s.l8} data-label={`${hText(target)} ${u}`} />
            {shown.map((d, k) => {
              const t = Math.round(d.total * 10) / 10;
              return (
                <i
                  key={d.day}
                  className={cx(s.mb, t < target && s.mbU, t > target && s.mbO)}
                  data-day={d.day}
                  title={`${rangeText(d.day, d.day)} · ${hText(t)} ${u}`}
                  style={{
                    ["--i" as string]: k + 0.4 * (weekOf[k] ?? 0),
                    ["--t" as string]: t,
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>
      <div className={s.ac}>
        {onRemove && (
          <span
            className={s.dangerBtn}
            title={`Takes ${person.name} out of ${team} in ${bar.name} only: their capacity there goes, other sprints stay. Nothing is written before Save changes.`}
          >
            <Button variant="ghost" icon="trash" onClick={onRemove}>
              Remove user
            </Button>
          </span>
        )}
        <span className={s.spacer} />
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" disabled={!hours} onClick={() => hours && onSave(hours)}>
          Save
        </Button>
      </div>
    </EditorPopover>
  );
}
