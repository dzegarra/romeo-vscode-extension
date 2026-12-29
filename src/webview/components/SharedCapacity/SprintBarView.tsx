import {
  memo,
  useContext,
  useRef,
  useMemo,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { type Day } from "../../../core/planner/dates.ts";
import { LABEL_EDGE } from "../../useLiveLabelWidth.ts";
import { Glyph } from "../icons.tsx";
import { type CapacityUnits } from "../../../core/planner/people/units.ts";
import { RenderCount } from "../../pageStore.ts";
import { useCapacityUi } from "../../planner/capacityUiStore.ts";
import { cx } from "../cx.ts";
import { skipText, type ActivityInfo, type SprintBar } from "./model.ts";
import { isClick, repeatHeld, stepsFromPx, type RepeatKey } from "./barGesture.ts";
import s from "./SharedCapacity.module.css";
import {
  CHAR_W,
  PAD_W,
  HANDLE_MIN,
  type BarAddress,
  type BarEdits,
  type RepeatAim,
  type WriteState,
  LOCKED_TEXT,
  TimeUnit,
  hText,
  infoOf,
  round1,
} from "./shared.ts";
import { WriteMark } from "./WriteMark.tsx";

/** A segment's label by what fits (FR-003, board): "Dev 3" from 46 px, then "3" from 16 px, then none. */
export function segmentLabel(label: string, hours: number, width: number): string {
  const fits = (text: string, least: number): boolean =>
    width >= least && text.length * CHAR_W + PAD_W <= width;
  const short = `${label.slice(0, 3)} ${hText(hours)}`;
  if (label !== "" && fits(short, 46)) return short;
  return fits(hText(hours), 16) ? hText(hours) : "";
}

/** The bar as the hours of a gesture draw it (056/D3): its own pieces only; the board keeps the written hours. */
function withTyped(
  base: SprintBar,
  hours: Readonly<Record<string, number>>,
  activities: readonly ActivityInfo[],
  time: CapacityUnits["time"],
): SprintBar {
  const order = (key: string): number =>
    key === "" ? activities.length : activities.findIndex((a) => a.key === key);
  const segments = Object.entries(hours)
    .filter(([, v]) => v > 0)
    .map(([key, v]) => ({ key, hours: round1(v) }))
    .sort(
      (a, b) => (order(a.key) < 0 ? 1e9 : order(a.key)) - (order(b.key) < 0 ? 1e9 : order(b.key)),
    );
  const total = round1(Object.values(hours).reduce((a, b) => a + b, 0));
  return {
    ...base,
    segments,
    total,
    edited: true,
    empty: total === 0,
    title:
      total === 0
        ? `${base.name} · no ${time.long}`
        : `${base.name} · ${segments.map((g) => `${g.key === "" ? "Unassigned" : g.key} ${String(g.hours)}`).join(", ")} · ${hText(total)} ${time.short}/day`,
  };
}

/** The quiet link of a sprint with no capacity; it stays in view beside the people column (060/FR-006). */
function AddCapacity({ onAdd }: { onAdd: () => void }) {
  return (
    <span
      {...LABEL_EDGE}
      className={s.add}
      role="button"
      tabIndex={0}
      onClick={(e) => {
        e.stopPropagation();
        onAdd();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        e.stopPropagation();
        onAdd();
      }}
    >
      Set capacity…
    </span>
  );
}

/** A team sprint's bar in its lane: activities in proportion, a state, and an address for each piece (T031). */
export const SprintBarView = memo(function SprintBarView({
  bar: written,
  personId,
  activities,
  x,
  edit,
  repeatKey,
  dayAt,
  mark,
  aim,
  onExact,
  locked,
  write,
  onRetry,
}: {
  bar: SprintBar;
  personId: string;
  activities: readonly ActivityInfo[];
  x: (d: Day) => number;
  edit: BarEdits | undefined;
  repeatKey: RepeatKey;
  /** The day under a pixel of the lane. */
  dayAt: (lane: Element, clientX: number) => Day;
  /** This sprint takes a repeated step, or is skipped (and why). */
  mark: { kind: "target" } | { kind: "skipped"; reason: string } | undefined;
  /** The pointer is over this bar: what a repeat would reach is shown from here. */
  aim: (aim: RepeatAim | undefined) => void;
  onExact: (bar: BarAddress) => void;
  /** The plan is locked: the bar keeps its colour and takes no edit (051/FR-013). */
  locked: boolean;
  /** The bar's write is running, not saved or in conflict (051/FR-012). */
  write: WriteState | undefined;
  onRetry: (() => void) | undefined;
}) {
  const time = useContext(TimeUnit);
  // The hours of a step, wheel or drag are held here (056/D3): each step redraws this bar only.
  const typed = useCapacityUi(
    (st) => st.pending[personId]?.[`${written.teamId}/${written.sprintId}`],
  );
  const bar = useMemo(
    () => (typed ? withTyped(written, typed, activities, time) : written),
    [written, typed, activities, time],
  );
  // A bar that began before the view is drawn from the view's first day (060/FR-006); its dates stay.
  const first = bar.drawnFrom ?? bar.start;
  const width = x(bar.end) - x(first) - 4;
  const address = { "data-person": personId, "data-team": bar.teamId, "data-sprint": bar.sprintId };
  const id = { personId, teamId: bar.teamId, sprintId: bar.sprintId };
  const writable = edit !== undefined && !bar.past && !bar.empty && !locked;
  const [picked, setPicked] = useState<string | undefined>();
  const current = bar.segments.find((g) => g.key === picked) ?? bar.segments[0];
  const pxPerHour = bar.total > 0 ? (width - bar.segments.length + 1) / bar.total : 0;
  const drag = useRef<{ x: number; applied: number; day: Day } | undefined>(undefined);
  /** The last day the pointer was over on this bar: where the keys repeat. */
  const lastDay = useRef<Day>(first);
  /** Where the press on the bar started: a click that moved 3 px or more is a drag and opens nothing (051/FR-018). */
  const down = useRef<{ x: number; y: number } | undefined>(undefined);
  const onBarKey = (e: KeyboardEvent<HTMLElement>): void => {
    const own = (k: RepeatKey): boolean => repeatKey === k;
    if (
      !writable ||
      !current ||
      (e.altKey && !own("alt")) ||
      (e.ctrlKey && !own("ctrl")) ||
      e.metaKey
    )
      return;
    const at = bar.segments.indexOf(current);
    if (e.key === "Enter") {
      if (e.target !== e.currentTarget) return;
      onExact(id);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      const next = bar.segments[at + (e.key === "ArrowLeft" ? -1 : 1)];
      if (next) setPicked(next.key);
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const held = repeatHeld(repeatKey, { ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey });
      edit.step(id, current.key, e.key === "ArrowUp" ? 1 : -1, held ? lastDay.current : undefined);
    } else if (e.key === "Delete") {
      edit.remove(id, current.key);
    } else return;
    e.preventDefault();
  };
  return (
    <RenderCount id="Cap.Bar">
      <span
        className={cx(
          s.sb,
          bar.edited && s.edt,
          bar.past && s.pastBar,
          bar.empty && s.noHours,
          bar.drawnFrom !== undefined && s.fromStart,
        )}
        style={{ left: x(first) + 2, width }}
        title={mark?.kind === "skipped" ? `Skipped: ${skipText(mark.reason)}` : bar.title}
        data-bar=""
        data-writable={writable ? "" : undefined}
        data-write={write?.state}
        data-repeat={mark?.kind}
        tabIndex={writable ? 0 : undefined}
        onKeyDown={onBarKey}
        onPointerDown={(e) => {
          down.current = e.button === 0 ? { x: e.clientX, y: e.clientY } : undefined;
        }}
        onClick={(e) => {
          const pressed = down.current;
          down.current = undefined;
          if (!writable || e.defaultPrevented) return;
          // A handle, the write mark and its card have their own press.
          if ((e.target as Element).closest("[data-boundary],[data-mark]")) return;
          if (isClick(pressed, { x: e.clientX, y: e.clientY })) onExact(id);
        }}
        onPointerMove={(e) => {
          const lane = e.currentTarget.parentElement;
          if (lane) lastDay.current = dayAt(lane, e.clientX);
        }}
        onPointerLeave={() => edit?.flush?.(id)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) edit?.flush?.(id);
        }}
        {...address}
      >
        {bar.past && (
          <b className={s.lk} aria-label="Past: read-only" role="img">
            <Glyph name="lock" />
          </b>
        )}
        {bar.empty
          ? edit?.set &&
            !bar.past &&
            // Locked: no Add (051/FR-013), the empty slot stays.
            (locked ? null : <AddCapacity onAdd={() => onExact(id)} />)
          : bar.segments.map((g, i) => {
              const info = infoOf(activities, g.key);
              const segW = ((width - bar.segments.length + 1) * g.hours) / bar.total;
              const next = bar.segments[i + 1];
              const nextW = next ? ((width - bar.segments.length + 1) * next.hours) / bar.total : 0;
              return (
                <span
                  key={g.key}
                  className={s.cell}
                  style={{ flex: `${String((g.hours / bar.total) * 100)} 1 0` }}
                >
                  <i
                    className={s.part}
                    style={{ ["--c" as string]: info.colour }}
                    title={
                      writable
                        ? `${info.label} ${hText(g.hours)} ${time.short}/day · scroll to change`
                        : locked && !bar.past && !bar.empty
                          ? `${info.label} ${hText(g.hours)} ${time.short}/day · ${LOCKED_TEXT}`
                          : `${info.label} ${hText(g.hours)}`
                    }
                    data-activity={g.key}
                    data-picked={writable && current?.key === g.key ? "" : undefined}
                    {...address}
                  >
                    <span className={s.stick} {...LABEL_EDGE}>
                      {segmentLabel(info.label, g.hours, segW)}
                    </span>
                  </i>
                  {next && writable && segW >= HANDLE_MIN && nextW >= HANDLE_MIN && (
                    <b
                      className={s.cutAt}
                      data-boundary=""
                      data-before={g.key}
                      data-after={next.key}
                      {...address}
                      {...{
                        role: "separator",
                        "aria-orientation": "vertical" as const,
                        "aria-label": `Move ${time.long} between ${info.label} and ${infoOf(activities, next.key).label}`,
                        "aria-valuenow": g.hours,
                        tabIndex: 0,
                        onPointerDown: (e: PointerEvent<HTMLElement>) => {
                          if (e.button !== 0) return;
                          e.stopPropagation();
                          e.currentTarget.setPointerCapture(e.pointerId);
                          const lane = e.currentTarget.closest("[data-bar]")?.parentElement;
                          // The repeat's day is where the drag starts.
                          const day = lane ? dayAt(lane, e.clientX) : first;
                          drag.current = { x: e.clientX, applied: 0, day };
                          aim({ bar: id, activities: [g.key, next.key], day, frozen: true });
                        },
                        onPointerMove: (e: PointerEvent<HTMLElement>) => {
                          const d = drag.current;
                          if (!d) return;
                          const delta =
                            stepsFromPx(e.clientX - d.x, pxPerHour, time.step) - d.applied;
                          const held = repeatHeld(repeatKey, {
                            ctrl: e.ctrlKey || e.metaKey,
                            alt: e.altKey,
                            shift: e.shiftKey,
                          });
                          if (delta !== 0)
                            d.applied += edit.drag(
                              id,
                              g.key,
                              next.key,
                              delta,
                              held ? d.day : undefined,
                            );
                        },
                        onPointerUp: () => {
                          drag.current = undefined;
                          aim(undefined);
                        },
                        onPointerCancel: () => {
                          drag.current = undefined;
                          aim(undefined);
                        },
                        onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
                          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                          e.preventDefault();
                          e.stopPropagation();
                          const held = repeatHeld(repeatKey, {
                            ctrl: e.ctrlKey,
                            alt: e.altKey,
                            shift: e.shiftKey,
                          });
                          edit.drag(
                            id,
                            g.key,
                            next.key,
                            e.key === "ArrowRight" ? 1 : -1,
                            held ? lastDay.current : undefined,
                          );
                        },
                      }}
                    />
                  )}
                </span>
              );
            })}
        {write && <WriteMark write={write} onRetry={onRetry} locked={locked} />}
      </span>
    </RenderCount>
  );
});
