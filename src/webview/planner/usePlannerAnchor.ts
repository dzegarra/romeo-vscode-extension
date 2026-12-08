import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";
import type { TeamsLayout } from "../../core/planner/layout.ts";
import { chainShift, tokenY, type ScrollAnchor } from "./anchor.ts";

interface Held {
  /** The layout shown when the change was asked for: the next one is the result. */
  layout: TeamsLayout;
  /** The cards to keep still, the first one still drawn wins. */
  anchors: ScrollAnchor[];
}

export interface PlannerAnchor {
  /**
   * Called right before a change of the folds or the density, with the card to keep still (a token of `anchor.ts`),
   * or a chain of them (`anchorsInView`): the first one still drawn in the next layout is the one held.
   */
  hold: (token: string | readonly ScrollAnchor[] | undefined) => void;
  /** Moves the scroll for a hold, once the next layout is in the page; the board calls it before its slide. */
  keep: () => void;
}

/**
 * `hold(token)` is called right before a change of the folds: once the next layout is drawn (before it is painted)
 * the scroll moves by as much as the card `token` moved, so it stays where it was on screen. A change that leaves the
 * layout as it was drops the hold. The board calls `keep` before its slide measures the boxes, so the slide starts
 * from the new scroll; the effect here is for a page with no slide.
 */
export function usePlannerAnchor(
  area: RefObject<HTMLElement | null>,
  layout: TeamsLayout | undefined,
): PlannerAnchor {
  const latest = useRef(layout);
  latest.current = layout;
  const held = useRef<Held | undefined>(undefined);
  const hold = useCallback((token: string | readonly ScrollAnchor[] | undefined): void => {
    const shown = latest.current;
    if (!shown) return;
    let anchors: ScrollAnchor[] = [];
    if (typeof token === "string") {
      const y = tokenY(shown, token);
      if (y !== undefined) anchors = [{ token, y }];
    } else if (token) anchors = [...token];
    const next: Held = { layout: shown, anchors };
    held.current = next;
    // Nothing was redrawn by the next frame: the hold is stale, a later change must not use it.
    globalThis.requestAnimationFrame(() => {
      if (held.current === next) held.current = undefined;
    });
  }, []);
  const keep = useCallback((): void => {
    const pending = held.current;
    const element = area.current;
    const now = latest.current;
    if (!pending || !element || !now || now === pending.layout) return;
    held.current = undefined;
    const shift = chainShift(pending.anchors, now);
    if (shift) element.scrollTop += shift;
  }, [area]);
  useLayoutEffect(keep, [keep, layout]);
  return { hold, keep };
}
