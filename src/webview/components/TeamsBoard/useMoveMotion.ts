// After a move, the boxes of the board slide from where they were to where the new layout puts them, so the eye
// follows the card and the parents that grow or shrink (FLIP). Each box carries `data-flip` (its stable key, the
// same before and after even when React mounts it again under another parent) and `data-flip-size` when its size
// animates too. Only while `active`: a fold, a zoom or a scroll redraws at once. With `fromRoot` the places are
// measured from `root`, for boxes that change parent (a card given to another person's lane, 035): the slide starts
// where the box was on the board, whichever parent it is in now.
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

/** The id of this hook's slides, so a new layout stops only those. */
const FLIP_ID = "flip";

const px = (n: number): string => `${String(n)}px`;

/** The offset of `node`'s offset parent from `root` (0 when it is `root`). */
function parentOffset(node: HTMLElement, root: HTMLElement): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (
    let p = node.offsetParent as HTMLElement | null;
    p && p !== root && root.contains(p);
    p = p.offsetParent as HTMLElement | null
  ) {
    x += p.offsetLeft + p.clientLeft;
    y += p.offsetTop + p.clientTop;
  }
  return { x, y };
}

/** Remembers the boxes of each new `layout`; with `active`, animates each one that moved from its old place. */
export function useMoveMotion(
  root: RefObject<HTMLElement | null>,
  layout: unknown,
  active: boolean,
  options: { fromRoot?: boolean } = {},
): void {
  const last = useRef(new Map<string, Rect>());
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const animate = active && typeof el.animate === "function" && !skip();
    const next = new Map<string, Rect>();
    for (const node of el.querySelectorAll<HTMLElement>("[data-flip]")) {
      const key = node.dataset["flip"] ?? "";
      // A slide still running (a second render soon after the move, as the capacity that follows the plan): where
      // the box is drawn now is where the next slide starts; measured once the slide is stopped, so `last` keeps
      // the places of the layout, not a frame of the slide.
      const running = node.getAnimations?.().filter((a) => a.id === FLIP_ID) ?? [];
      const drawn =
        running.length > 0
          ? (() => {
              const style = getComputedStyle(node);
              return {
                x: parseFloat(style.left),
                y: parseFloat(style.top),
                w: node.offsetWidth,
                h: node.offsetHeight,
              };
            })()
          : undefined;
      for (const a of running) a.cancel();
      const base = options.fromRoot ? parentOffset(node, el) : { x: 0, y: 0 };
      const rect = {
        x: node.offsetLeft,
        y: node.offsetTop,
        w: node.offsetWidth,
        h: node.offsetHeight,
      };
      // Kept in `root`'s frame with `fromRoot`; compared and animated in the parent's own.
      next.set(key, { ...rect, x: rect.x + base.x, y: rect.y + base.y });
      const kept = last.current.get(key);
      const prev = drawn ?? (kept && { ...kept, x: kept.x - base.x, y: kept.y - base.y });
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
        { ...OPTIONS, id: FLIP_ID },
      );
    }
    last.current = next;
    // Only a new layout is a change of place; `active` is read with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);
}
