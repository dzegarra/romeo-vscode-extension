// The zoom of the Capacity planner (058): px per day within `BOARD_ZOOM.capacityPlanner`, one value for the three
// views, kept in the page's saved state. The − / + and reset buttons and Ctrl (Cmd on macOS) + wheel change it; the day under
// the pointer (the middle of the days for a button) stays where it was.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { BOARD_ZOOM, clampZoom, wheelZoom, zoomIn, zoomOut } from "../../core/board/timeScale.ts";
import { isZoomWheel, scrollAfterZoom } from "../../core/timeline/zoom.ts";

const LIMITS = BOARD_ZOOM.capacityPlanner;
const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent);
/** The wheel key that zooms, as the buttons' tooltips name it. */
export const ZOOM_KEY = IS_MAC ? "Cmd" : "Ctrl";
/** Less than this apart is the same zoom (the limits are not whole px). */
const EPSILON = 1e-6;

export interface CapacityZoom {
  /** Px per day. */
  px: number;
  /** `px` in percent of the default. */
  percent: number;
  atMin: boolean;
  atMax: boolean;
  zoomBy: (direction: "in" | "out") => void;
  /** Back to the default. */
  reset: () => void;
}

/**
 * `saved` is the value the page kept; `onChange` keeps a new one. `scroller` is the board's scrolling area and
 * `laneStart` the px before the days in it (the pinned columns); `rescale` tells the page the factor so it can fix the
 * scroll positions it kept for the views that are not shown.
 */
export function useCapacityZoom(options: {
  saved: number | undefined;
  onChange: (px: number) => void;
  scroller: HTMLElement | null;
  laneStart: number;
  rescale: (ratio: number) => void;
}): CapacityZoom {
  const { scroller } = options;
  const [px, setPx] = useState(() => clampZoom(options.saved, LIMITS));
  const live = useRef({ ...options, px });
  live.current = { ...options, px };
  const pending = useRef<{ cursorX: number; ratio: number; left: number } | undefined>(undefined);

  const apply = useCallback((next: number, cursorX: number | undefined): void => {
    const { px: now, scroller: area, laneStart } = live.current;
    if (Math.abs(next - now) < EPSILON) return;
    const x = cursorX ?? (area ? laneStart + (area.clientWidth - laneStart) / 2 : laneStart);
    // Two steps before the draw: the first's position and ratio still apply to the second.
    const before = pending.current;
    pending.current = {
      cursorX: x,
      ratio: (before?.ratio ?? 1) * (next / now),
      left: before?.left ?? area?.scrollLeft ?? 0,
    };
    live.current.px = next;
    setPx(next);
    live.current.onChange(next);
  }, []);

  // After the zoom is drawn: the day under the pointer is where it was.
  useLayoutEffect(() => {
    const zoom = pending.current;
    if (!zoom) return;
    pending.current = undefined;
    const area = live.current.scroller;
    if (area)
      area.scrollLeft = scrollAfterZoom(
        zoom.left,
        zoom.cursorX,
        live.current.laneStart,
        zoom.ratio,
      );
    live.current.rescale(zoom.ratio);
  }, [px]);

  // Ctrl + wheel (a pinch is one): the deltas of a frame add up, so the board is drawn once. A bar of Members capacity that
  // takes the wheel prevents the default first (045/FR-009): then it never zooms.
  useEffect(() => {
    if (!scroller) return undefined;
    let delta = 0;
    let cursor = 0;
    let frame: number | undefined;
    const flush = (): void => {
      frame = undefined;
      const total = delta;
      delta = 0;
      apply(wheelZoom(live.current.px, LIMITS, total), cursor);
    };
    const onWheel = (event: WheelEvent): void => {
      if (event.defaultPrevented || !isZoomWheel(event, "ctrl", IS_MAC)) return;
      event.preventDefault();
      const unit = [1, 33, 400].at(event.deltaMode) ?? 1;
      delta += (event.deltaY || event.deltaX) * unit;
      cursor = event.clientX - scroller.getBoundingClientRect().left;
      frame ??= window.requestAnimationFrame(flush);
    };
    scroller.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      scroller.removeEventListener("wheel", onWheel);
      if (frame !== undefined) window.cancelAnimationFrame(frame);
    };
  }, [scroller, apply]);

  const zoomBy = useCallback(
    (direction: "in" | "out"): void =>
      apply((direction === "in" ? zoomIn : zoomOut)(live.current.px, LIMITS), undefined),
    [apply],
  );

  const reset = useCallback((): void => apply(LIMITS.default, undefined), [apply]);

  return {
    px,
    percent: (px / LIMITS.default) * 100,
    reset,
    atMin: px <= LIMITS.min + EPSILON,
    atMax: px >= LIMITS.max - EPSILON,
    zoomBy,
  };
}
