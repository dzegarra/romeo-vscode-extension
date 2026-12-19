// After a move, the boxes of the board slide from where they were to where the new layout puts them, so the eye
// follows the card and the parents that grow or shrink (FLIP). Each box carries `data-flip` (its stable key, the
// same before and after even when React mounts it again under another parent) and `data-flip-size` when its size
// animates too; a box that was not there fades in. Only while `active` (a move, a fold, a change of density): a zoom
// or a scroll redraws at once. `beforeMeasure` runs first, once a new layout is in the page: there the page may move
// the scroll to keep a card still on screen, and the slides start where the boxes were on screen, so that card does
// not move at all while the others slide around it. With `fromRoot` the places are
// measured from `root`, for boxes that change parent (a card given to another person's lane, 035): the slide starts
// where the box was on the board, whichever parent it is in now.
import { MotionGlobalConfig } from "motion/react-sync";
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
const FADE_ID = "flipFade";

const px = (n: number): string => `${String(n)}px`;

/** The offset of `node`'s offset parent from `root` (0 when it is `root`); one per parent in a pass (`seen`). */
function parentOffset(
  node: HTMLElement,
  root: HTMLElement,
  seen: Map<HTMLElement, { x: number; y: number }>,
): { x: number; y: number } {
  const p = node.offsetParent as HTMLElement | null;
  if (!p || p === root || !root.contains(p)) return { x: 0, y: 0 };
  const known = seen.get(p);
  if (known) return known;
  const up = parentOffset(p, root, seen);
  const here = { x: up.x + p.offsetLeft + p.clientLeft, y: up.y + p.offsetTop + p.clientTop };
  seen.set(p, here);
  return here;
}

/** Remembers the boxes of each new `layout`; with `active`, animates each one that moved from its old place. */
export function useMoveMotion(
  root: RefObject<HTMLElement | null>,
  layout: unknown,
  active: boolean,
  options: { fromRoot?: boolean; beforeMeasure?: () => void } = {},
): void {
  const last = useRef(new Map<string, Rect>());
  const before = useRef(options.beforeMeasure);
  before.current = options.beforeMeasure;
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    // How far the board moved on screen when the page moved the scroll: the old places, seen from the new scroll.
    const was = before.current ? el.getBoundingClientRect() : undefined;
    before.current?.();
    const now = was && el.getBoundingClientRect();
    const dx = was && now ? was.left - now.left : 0;
    const dy = was && now ? was.top - now.top : 0;
    const animate = active && typeof el.animate === "function" && !skip();
    const next = new Map<string, Rect>();
    // One read for the whole board: the slides of this hook that are still running, by box.
    const sliding = new Map<Element, Animation[]>();
    if (typeof el.getAnimations === "function")
      for (const a of el.getAnimations({ subtree: true })) {
        if (a.id !== FLIP_ID) continue;
        const target = (a.effect as KeyframeEffect | null)?.target;
        if (target) sliding.set(target, [...(sliding.get(target) ?? []), a]);
      }
    const offsets = new Map<HTMLElement, { x: number; y: number }>();
    for (const node of el.querySelectorAll<HTMLElement>("[data-flip]")) {
      const key = node.dataset["flip"] ?? "";
      // A slide still running (a second render soon after the move, as the capacity that follows the plan): where
      // the box is drawn now is where the next slide starts; measured once the slide is stopped, so `last` keeps
      // the places of the layout, not a frame of the slide.
      const running = sliding.get(node) ?? [];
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
      const base = options.fromRoot ? parentOffset(node, el, offsets) : { x: 0, y: 0 };
      const rect = {
        x: node.offsetLeft,
        y: node.offsetTop,
        w: node.offsetWidth,
        h: node.offsetHeight,
      };
      // Kept in `root`'s frame with `fromRoot`; compared and animated in the parent's own.
      next.set(key, { ...rect, x: rect.x + base.x, y: rect.y + base.y });
      const kept = last.current.get(key);
      const from = drawn ?? (kept && { ...kept, x: kept.x - base.x, y: kept.y - base.y });
      const prev = from && { ...from, x: from.x + dx, y: from.y + dy };
      if (!animate) continue;
      if (!prev) {
        // New on the board (what a fold opened): it fades in while the others slide.
        if (last.current.size > 0)
          node.animate([{ opacity: 0 }, { opacity: 1 }], { ...OPTIONS, id: FADE_ID });
        continue;
      }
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
