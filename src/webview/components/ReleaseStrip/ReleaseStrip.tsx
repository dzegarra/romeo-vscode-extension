import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type RefObject,
} from "react";
import type { Day } from "../../../core/planner/dates.ts";
import { percentOfDay } from "../../../core/planner/geometry.ts";
import {
  createdLabelFits,
  placeFlags,
  textWidthIn,
  type FlagBox,
  type StripMark,
} from "../../../core/planner/stripFlags.ts";
import { cx } from "../cx.ts";
import s from "./ReleaseStrip.module.css";

export type { StripMark };

export interface ReleaseStripProps {
  /** The release's days. */
  start: Day;
  end: Day;
  today: Day;
  /** The finish of the last sprint created in Azure DevOps: what follows is projected. */
  createdUntil?: Day;
  /** The days the board shows now, as the window. */
  from: Day;
  to: Day;
  /** "Nov 16" and "Feb 7", written under the strip's ends. */
  startLabel: string;
  endLabel: string;
  /** "sprints created until Jan 8"; left out when none is projected. */
  createdLabel?: string;
  /** Marks over the strip with their flags (the range's own marks). */
  marks?: readonly StripMark[];
  /** The word on today's flag. */
  todayLabel?: string;
  /** The window was dragged, or a spot clicked: the day the board should centre on. */
  onCenter?: (day: Day) => void;
}

const pct = (value: number): string => `${String(value)}%`;

/** The width of the strip and its font, to place the flags. */
function useStripBox(strip: RefObject<HTMLDivElement | null>): { width: number; font: string } {
  const [box, setBox] = useState({ width: 0, font: "" });
  useLayoutEffect(() => {
    const element = strip.current;
    if (!element) return undefined;
    const read = (): void => {
      const { fontFamily, fontSize } = getComputedStyle(element);
      setBox({ width: element.clientWidth, font: `500 ${fontSize} ${fontFamily}` });
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  }, [strip]);
  return box;
}

/** A flag sits against its pole, anchored on that side so a slightly wrong width never moves it off the pole. */
const flagStyle = (flag: FlagBox, width: number): CSSProperties =>
  flag.side === "right" ? { left: flag.left } : { right: width - flag.right };

/**
 * The release on one line (032 T018): the past, the sprints created (the rest is hatched, projected), today, the marks
 * and the end of the release, with a window for what the board shows. A click on the strip centres the board there;
 * a drag on the window moves it.
 */
export function ReleaseStrip({
  start,
  end,
  today,
  createdUntil,
  from,
  to,
  startLabel,
  endLabel,
  createdLabel,
  marks = [],
  todayLabel = "today",
  onCenter,
}: ReleaseStripProps) {
  const strip = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const grab = useRef<number | undefined>(undefined);
  const box = useStripBox(strip);
  const textWidth = useMemo(
    () => textWidthIn(document.createElement("canvas").getContext("2d"), box.font),
    [box.font],
  );
  const left = percentOfDay(from, start, end);
  const right = percentOfDay(to, start, end);
  const now = percentOfDay(today, start, end);
  const created = createdUntil === undefined ? 100 : percentOfDay(createdUntil, start, end);
  const { today: todayFlag, marks: placed } = placeFlags(
    marks,
    { start, end, today },
    box.width,
    textWidth,
    todayLabel,
  );

  const dayAt = (event: PointerEvent, offset: number): Day => {
    const rect = track.current?.getBoundingClientRect();
    const fraction =
      rect && rect.width > 0 ? (event.clientX - rect.left) / rect.width - offset / 100 : 0;
    return Math.round(start + Math.max(0, Math.min(1, fraction)) * (end - start));
  };

  return (
    <div ref={strip} className={s.strip}>
      <div
        ref={track}
        className={s.track}
        data-testid="strip-track"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          const onWindow =
            event.target instanceof Element && event.target.closest("[data-strip-window]") !== null;
          // Dragging the window keeps the spot that was grabbed; a click elsewhere centres on it
          const rect = track.current?.getBoundingClientRect();
          const where =
            rect && rect.width > 0 ? ((event.clientX - rect.left) / rect.width) * 100 : 0;
          grab.current = onWindow ? where - (left + right) / 2 : 0;
          onCenter?.(dayAt(event, grab.current));
        }}
        onPointerMove={(event) => {
          if (grab.current !== undefined) onCenter?.(dayAt(event, grab.current));
        }}
        onPointerUp={() => {
          grab.current = undefined;
        }}
        onPointerCancel={() => {
          grab.current = undefined;
        }}
      >
        <div className={s.bar} aria-hidden="true">
          <span className={s.past} style={{ width: pct(now) }} />
          <span className={s.projected} style={{ left: pct(created) }} />
        </div>
        <div
          className={s.window}
          data-strip-window=""
          style={{ left: pct(left), width: pct(Math.max(0.6, right - left)) }}
          role="img"
          aria-label={`What the board shows: ${startLabel} to ${endLabel}. Drag to move, or scroll the board`}
        />
        <span className={s.now} aria-hidden="true" style={{ left: pct(now) }} />
        {placed.map(({ mark, pct: at, flag }) => (
          <span key={`${String(mark.day)}|${mark.label}`}>
            <span
              className={cx(s.pole, !flag && s.poleShort, mark.day < today && s.faded)}
              style={{ left: pct(at) }}
              title={mark.label}
            />
            {flag && (
              <span
                className={cx(
                  s.flag,
                  flag.side === "left" ? s.flagLeft : s.flagRight,
                  mark.day < today && s.faded,
                )}
                style={flagStyle(flag, box.width)}
                title={mark.label}
              >
                {mark.label}
              </span>
            )}
          </span>
        ))}
        {todayFlag && (
          <span
            className={cx(s.flag, s.today, todayFlag.side === "left" ? s.flagLeft : s.flagRight)}
            style={flagStyle(todayFlag, box.width)}
          >
            {todayLabel}
          </span>
        )}
      </div>
      <span className={s.startLabel}>{startLabel}</span>
      <span className={s.endLabel}>{endLabel}</span>
      {createdLabel &&
        createdLabelFits(
          { text: createdLabel, pct: created },
          { start: startLabel, end: endLabel },
          box.width,
          textWidth,
        ) && (
          <span className={s.created} style={{ left: pct(created) }}>
            {createdLabel}
          </span>
        )}
    </div>
  );
}
