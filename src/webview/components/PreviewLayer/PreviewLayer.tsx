import { useId } from "react";
import type { DrawnArrow } from "../../../core/planner/arrows.ts";
import type { Rect } from "../../../core/planner/layout.ts";
import { PlanCard } from "../PlanCard/PlanCard.tsx";
import type { PlanItemModel } from "../PlanCard/planCardTypes.ts";
import s from "./PreviewLayer.module.css";

export interface PreviewOverlay {
  /** The places the option would write to: a dashed frame and "Preview". */
  frames: readonly Rect[];
  /** The card at the place it leaves: a ghost. */
  ghost?: { model: PlanItemModel; rect: Rect };
  /** The dashed arrow from the old place to the new one. */
  move?: { from: Rect; to: Rect };
  /** The arrows the option takes away. */
  removed: readonly DrawnArrow[];
  /** The part a Feature box grows by when its dates stretch. */
  extension?: Rect;
  width: number;
  height: number;
}

/** Next to each other: straight across the gap. Otherwise through the row gap above the cards, never across their text. */
export function moveRoute(from: Rect, to: Rect): string {
  const toRight = to.x > from.x;
  const edge = (rect: Rect, right: boolean): number => rect.x + (right ? rect.w : 0);
  const gap = toRight ? to.x - edge(from, true) : from.x - edge(to, true);
  if (from.y === to.y && gap <= 24) {
    const y = from.y + from.h / 2;
    const end = edge(to, !toRight) + (toRight ? -8 : 8);
    return `M ${String(edge(from, toRight))} ${String(y)} L ${String(end)} ${String(y)}`;
  }
  const fromX = from.x + from.w / 2;
  const toX = to.x + to.w / 2;
  const above = Math.min(from.y, to.y) - 14;
  return `M ${String(fromX)} ${String(from.y)} L ${String(fromX)} ${String(above)} L ${String(toX)} ${String(above)} L ${String(toX)} ${String(to.y - 8)}`;
}

const at = ({ x, y, w, h }: Rect) => ({ left: x, top: y, width: w, height: h });

/**
 * What the previewed option adds to the board, which is drawn from the plan as it would be: the new place framed, a
 * ghost at the old one, an arrow between them, the stretch of a Feature and the arrows it removes. Takes no input.
 */
export function PreviewLayer({ overlay }: { overlay: PreviewOverlay }) {
  const { move, ghost, extension } = overlay;
  const id = useId();
  const red = `${id}-removed`;
  const pale = `${id}-move`;
  return (
    <div className={s.layer} aria-hidden="true" inert data-preview="">
      {extension && <div className={s.extension} style={at(extension)} />}
      {ghost && (
        <div className={s.ghost} style={{ left: ghost.rect.x, top: ghost.rect.y }}>
          <PlanCard model={{ ...ghost.model, width: ghost.rect.w, dragging: true }} />
        </div>
      )}
      {overlay.frames.map((frame) => (
        <div key={`${String(frame.x)}|${String(frame.y)}`}>
          <div
            className={s.frame}
            style={at({ x: frame.x - 2, y: frame.y - 2, w: frame.w + 4, h: frame.h + 4 })}
          />
          <span className={s.label} style={{ left: frame.x, top: frame.y + frame.h + 4 }}>
            Preview
          </span>
        </div>
      ))}
      <svg className={s.svg} width={overlay.width} height={overlay.height}>
        <defs>
          {[
            [red, s.headRemoved],
            [pale, s.headMove],
          ].map(([marker, className]) => (
            <marker
              key={marker}
              id={marker}
              orient="auto"
              markerUnits="userSpaceOnUse"
              markerWidth="6"
              markerHeight="6"
              refX="0"
              refY="3"
              overflow="visible"
            >
              <path d="M0 0 L6 3 L0 6 Z" className={className} />
            </marker>
          ))}
        </defs>
        {overlay.removed.map((arrow) => {
          const d = arrow.d ?? arrow.chevron;
          return d ? (
            <path key={arrow.key} d={d} className={s.removed} markerEnd={`url(#${red})`} />
          ) : null;
        })}
        {move && (
          <path d={moveRoute(move.from, move.to)} className={s.move} markerEnd={`url(#${pale})`} />
        )}
      </svg>
    </div>
  );
}
