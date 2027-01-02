import { useId } from "react";
import type { DrawnArrow } from "../../../core/planner/arrows.ts";
import type { Rect } from "../../../core/planner/layout.ts";
import { PlanCard } from "../PlanCard/PlanCard.tsx";
import type { PlanItemModel } from "../PlanCard/planCardTypes.ts";
import s from "./PreviewLayer.module.css";

export interface PreviewOverlay {
  /** The places the option would write to: a glowing frame and "Preview". */
  frames: readonly Rect[];
  /** The cards at the places they leave: faded. */
  ghosts: readonly { model: PlanItemModel; rect: Rect }[];
  /** A dashed arrow from each old place to the new one. */
  moves: readonly { from: Rect; to: Rect }[];
  /** The arrows the option takes away. */
  removed: readonly DrawnArrow[];
  /** The part a Feature box grows by when its dates stretch. */
  extension?: Rect;
  width: number;
  height: number;
}

/** The middle of the room between two sprint columns, out from a card's side (px) */
const GUTTER = 10;

/**
 * Next to each other: straight across. In the same row: over it, by the row gap. To another row: out of the card's
 * side, along the room between two columns, then into the new place from the row gap above it (from its side when both
 * are in one column). So it never crosses the text of a card.
 */
export function moveRoute(from: Rect, to: Rect): string {
  const toRight = to.x > from.x;
  const edge = (rect: Rect, right: boolean): number => rect.x + (right ? rect.w : 0);
  const midY = (rect: Rect): number => rect.y + rect.h / 2;
  const path = (...points: [number, number][]): string =>
    points.map(([x, y], i) => `${i ? "L" : "M"} ${String(x)} ${String(y)}`).join(" ");
  if (from.y === to.y) {
    const gap = toRight ? to.x - edge(from, true) : from.x - edge(to, true);
    if (gap <= 2 * GUTTER + 4) {
      const end = edge(to, !toRight) + (toRight ? -8 : 8);
      return path([edge(from, toRight), midY(from)], [end, midY(from)]);
    }
    const above = from.y - GUTTER;
    const fromX = from.x + from.w / 2;
    const toX = to.x + to.w / 2;
    return path([fromX, from.y], [fromX, above], [toX, above], [toX, to.y - 6]);
  }
  if (from.x === to.x) {
    const side = from.x - GUTTER;
    return path([from.x, midY(from)], [side, midY(from)], [side, midY(to)], [to.x - 6, midY(to)]);
  }
  const side = edge(from, toRight) + (toRight ? GUTTER : -GUTTER);
  const above = to.y - GUTTER;
  const toX = to.x + to.w / 2;
  return path(
    [edge(from, toRight), midY(from)],
    [side, midY(from)],
    [side, above],
    [toX, above],
    [toX, to.y - 6],
  );
}

const at = ({ x, y, w, h }: Rect) => ({ left: x, top: y, width: w, height: h });

/**
 * What the previewed option adds to the board, which is drawn from the plan as it would be: the new places framed with a glow, a
 * faded card at each old one, whose place the board keeps, an arrow between the two, the stretch of a Feature and the arrows it removes. Takes no input.
 */
export function PreviewLayer({ overlay }: { overlay: PreviewOverlay }) {
  const { moves, ghosts, extension } = overlay;
  const id = useId();
  const red = `${id}-removed`;
  const pale = `${id}-move`;
  return (
    <div className={s.layer} aria-hidden="true" inert data-preview="">
      {extension && <div className={s.extension} style={at(extension)} />}
      {ghosts.map(({ model, rect }) => (
        <div
          key={model.id}
          className={s.ghost}
          // A chip of the "No sprint" line is lower than a card
          style={{ left: rect.x, top: rect.y, height: rect.h }}
          data-ghost={model.id}
        >
          <PlanCard model={{ ...model, width: rect.w, dragging: true, held: true }} />
        </div>
      ))}
      {overlay.frames.map((frame) => (
        <div key={`${String(frame.x)}|${String(frame.y)}`}>
          <div
            className={s.frame}
            style={at({ x: frame.x - 4, y: frame.y - 4, w: frame.w + 8, h: frame.h + 8 })}
          />
          <span className={s.label} style={{ left: frame.x, top: frame.y + frame.h + 5 }}>
            Preview
          </span>
        </div>
      ))}
      <svg className={s.svg} width={overlay.width} height={overlay.height}>
        <defs>
          {[
            { marker: red, className: s.headRemoved, size: 6, refX: 0 },
            // Larger, for the thick line; its tip stops at the frame round the new place.
            { marker: pale, className: s.headMove, size: 9, refX: 3 },
          ].map(({ marker, className, size, refX }) => (
            <marker
              key={marker}
              id={marker}
              orient="auto"
              markerUnits="userSpaceOnUse"
              markerWidth={size}
              markerHeight={size}
              refX={refX}
              refY={size / 2}
              overflow="visible"
            >
              <path
                d={`M0 0 L${String(size)} ${String(size / 2)} L0 ${String(size)} Z`}
                className={className}
              />
            </marker>
          ))}
        </defs>
        {overlay.removed.map((arrow) => {
          const d = arrow.d ?? arrow.chevron;
          return d ? (
            <path key={arrow.key} d={d} className={s.removed} markerEnd={`url(#${red})`} />
          ) : null;
        })}
        {moves.map(({ from, to }) => (
          <path
            key={`${String(from.x)}|${String(from.y)}`}
            d={moveRoute(from, to)}
            className={s.move}
            markerEnd={`url(#${pale})`}
          />
        ))}
      </svg>
    </div>
  );
}
