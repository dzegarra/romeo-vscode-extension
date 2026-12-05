import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";
import type { TeamsLayout } from "../../core/planner/layout.ts";
import { anchorShift, tokenY, type ScrollAnchor } from "./anchor.ts";

interface Held {
  /** The layout shown when the change was asked for: the next one is the result. */
  layout: TeamsLayout;
  anchor?: ScrollAnchor;
}

/**
 * `hold(token)` is called right before a change of the folds: once the next layout is drawn (before it is painted)
 * the scroll moves by as much as the card `token` moved, so it stays where it was on screen. A change that leaves the
 * layout as it was drops the hold.
 */
export function usePlannerAnchor(
  area: RefObject<HTMLElement | null>,
  layout: TeamsLayout | undefined,
): (token: string | undefined) => void {
  const latest = useRef(layout);
  latest.current = layout;
  const held = useRef<Held | undefined>(undefined);
  const hold = useCallback((token: string | undefined): void => {
    const shown = latest.current;
    if (!shown) return;
    const y = token === undefined ? undefined : tokenY(shown, token);
    const next: Held = {
      layout: shown,
      ...(token !== undefined && y !== undefined ? { anchor: { token, y } } : {}),
    };
    held.current = next;
    // Nothing was redrawn by the next frame: the hold is stale, a later change must not use it.
    globalThis.requestAnimationFrame(() => {
      if (held.current === next) held.current = undefined;
    });
  }, []);
  useLayoutEffect(() => {
    const pending = held.current;
    const element = area.current;
    if (!pending || !element || !layout || layout === pending.layout) return;
    held.current = undefined;
    const shift = pending.anchor ? anchorShift(pending.anchor, layout) : 0;
    if (shift) element.scrollTop += shift;
  }, [area, layout]);
  return hold;
}
