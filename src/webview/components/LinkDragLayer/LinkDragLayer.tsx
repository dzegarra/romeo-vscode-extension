import s from "./LinkDragLayer.module.css";

/** A new link being dragged (viewport pixels): from the handle (x0, y0) to the pointer (x, y); `target` is the id of the card under it. */
export interface LinkDragState {
  x0: number;
  y0: number;
  x: number;
  y: number;
  target?: number;
}

/**
 * The dashed line from the handle of a PBI to the pointer while a new link is dragged, over everything. The target card
 * is lit by the drag (`data-link-target` on it); the line turns blue while it is over one. Port of the old LinkDragLayer.
 */
export function LinkDragLayer({ drag }: { drag: LinkDragState | undefined }) {
  if (!drag) return null;
  return (
    <svg className={s.layer} aria-hidden="true">
      <defs>
        <marker
          id="pl-link-head"
          orient="auto"
          markerUnits="userSpaceOnUse"
          markerWidth="6"
          markerHeight="6"
          refX="0"
          refY="3"
          overflow="visible"
        >
          <path className={drag.target === undefined ? s.head : s.headOver} d="M0 0 L6 3 L0 6 Z" />
        </marker>
      </defs>
      <circle className={s.handle} cx={drag.x0} cy={drag.y0} r="5" />
      <path
        className={drag.target === undefined ? s.line : `${s.line} ${s.over}`}
        d={`M ${String(drag.x0)} ${String(drag.y0)} L ${String(drag.x)} ${String(drag.y)}`}
        markerEnd="url(#pl-link-head)"
      />
    </svg>
  );
}
