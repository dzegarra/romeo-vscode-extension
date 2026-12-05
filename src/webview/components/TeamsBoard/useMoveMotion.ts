// After a move, the boxes of the board slide from where they were to where the new layout puts them, so the eye
// follows the card and the parents that grow or shrink (FLIP). Each box carries `data-flip` (its stable key, the
// same before and after even when React mounts it again under another parent) and `data-flip-size` when its size
// animates too. Only while `active`: a fold, a zoom or a scroll redraws at once.
import { MotionGlobalConfig } from "motion/react";
import { useLayoutEffect, useRef, type RefObject } from "react";

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** DURATION.slow and EASE of `motion.tsx`: a card moving. */
const OPTIONS: KeyframeAnimationOptions = { duration: 280, easing: "cubic-bezier(.2,.8,.2,1)" };

const skip = (): boolean =>
  MotionGlobalConfig.skipAnimations === true ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const px = (n: number): string => `${String(n)}px`;

/** Remembers the boxes of each new `layout`; with `active`, animates each one that moved from its old place. */
export function useMoveMotion(
  root: RefObject<HTMLElement | null>,
  layout: unknown,
  active: boolean,
): void {
  const last = useRef(new Map<string, Rect>());
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const animate = active && typeof el.animate === "function" && !skip();
    const next = new Map<string, Rect>();
    for (const node of el.querySelectorAll<HTMLElement>("[data-flip]")) {
      const key = node.dataset["flip"] ?? "";
      const rect = {
        x: node.offsetLeft,
        y: node.offsetTop,
        w: node.offsetWidth,
        h: node.offsetHeight,
      };
      next.set(key, rect);
      const prev = last.current.get(key);
      if (!animate || !prev) continue;
      const sized = node.dataset["flipSize"] !== undefined;
      const moved = prev.x !== rect.x || prev.y !== rect.y;
      const resized = sized && (prev.w !== rect.w || prev.h !== rect.h);
      if (!moved && !resized) continue;
      node.animate(
        [
          {
            left: px(prev.x),
            top: px(prev.y),
            ...(sized ? { width: px(prev.w), height: px(prev.h) } : {}),
          },
          {
            left: px(rect.x),
            top: px(rect.y),
            ...(sized ? { width: px(rect.w), height: px(rect.h) } : {}),
          },
        ],
        OPTIONS,
      );
    }
    last.current = next;
    // Only a new layout is a change of place; `active` is read with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);
}
