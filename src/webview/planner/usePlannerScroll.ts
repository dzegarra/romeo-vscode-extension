// The scrolling area of the Release planner: its position as a store, the zoom anchor, the wheel, the drag and the
// keys, all in days (old `usePlannerScroll`, on days instead of columns).
import { MotionGlobalConfig } from "motion/react-sync";
import { useCallback, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import type { RefObject } from "react";
import type { Day } from "../../core/planner/dates.ts";
import {
  LABEL_W,
  ZOOM_STEPS,
  dayX,
  parseWindowKey,
  renderWindow,
  scrollAfterStep,
  scrollToDay,
  spanOutOfView,
  windowKey,
  type RenderWindow,
  type ScrollBox,
} from "../../core/planner/geometry.ts";
import { isZoomWheel } from "../../core/timeline/zoom.ts";

const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent);
/** A press moves this far (px) before it pans: less is a click. */
const PAN_THRESHOLD = 4;

type Listener = () => void;

/** The position and size of the scrolling area; what depends on it subscribes to the part it needs. */
export class ScrollStore {
  box: ScrollBox = { left: 0, top: 0, width: 1200, height: 700 };
  private readonly listeners = new Set<Listener>();

  readonly subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  set(box: ScrollBox): void {
    const old = this.box;
    if (
      old.left === box.left &&
      old.top === box.top &&
      old.width === box.width &&
      old.height === box.height
    )
      return;
    this.box = box;
    for (const listener of this.listeners) listener();
  }
}

/** The window to render: a new object only when it changes (7-day buckets and row buckets). */
export function useRenderWindow(
  store: ScrollStore,
  releaseStart: Day,
  pxPerWeek: number,
): RenderWindow {
  const key = useSyncExternalStore(store.subscribe, () =>
    windowKey(renderWindow(store.box, releaseStart, pxPerWeek)),
  );
  return parseWindowKey(key);
}

/** A value of the scroll position: the component renders again only when it changes. */
export function useScrollValue<T extends string | number | boolean>(
  store: ScrollStore,
  select: (box: ScrollBox) => T,
): T {
  return useSyncExternalStore(store.subscribe, () => select(store.box));
}

export interface ScrollControls {
  /** Centres today ("‹ Today", Home). */
  toToday: (smooth?: boolean) => void;
  /** Scrolls by `days` days (← and →: one sprint). */
  moveDays: (days: number) => void;
}

interface Options {
  store: ScrollStore;
  releaseStart: Day;
  pxPerWeek: number;
  /** The zoom as an index of `ZOOM_STEPS`. */
  step: number;
  today?: Day;
  /** Changes with the release: the first scroll goes to today once per release. */
  releaseKey: string;
  /** Where the page was scrolled when its tab was hidden: the first scroll of that release goes back there. */
  restore?: { release: string; left: number; top: number };
  ready: boolean;
  setStep: (step: number) => void;
  /** A press on the empty background that does not move (not a pan). */
  onBackgroundClick?: () => void;
}

/** Tests and the reader's reduced-motion setting scroll at once. */
const skipMotion = (): boolean =>
  MotionGlobalConfig.skipAnimations === true ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Whether today is entirely out of the viewport: the "‹ Today" button shows. */
export const todayHidden = (
  box: ScrollBox,
  releaseStart: Day,
  pxPerWeek: number,
  today: Day | undefined,
): boolean =>
  today !== undefined &&
  spanOutOfView({ from: today, to: today + 1 }, box, releaseStart, pxPerWeek);

/** A drag on the empty background of a scrolling area pans it in both directions; a press that does not move stays a click.
 * `ignore` adds selectors whose presses are left alone (bars, handles). Returns the cleanup. */
export function attachPan(
  area: HTMLElement,
  onBackgroundClick: () => (() => void) | undefined = () => undefined,
  ignore = "",
): () => void {
  let drag:
    | {
        x: number;
        y: number;
        left: number;
        top: number;
        id: number;
        moved: boolean;
        empty: boolean;
      }
    | undefined;
  const onPointerDown = (event: PointerEvent): void => {
    const box = area.getBoundingClientRect();
    const onBar =
      event.clientX > box.left + area.clientWidth || event.clientY > box.top + area.clientHeight;
    const target = event.target instanceof Element ? event.target : undefined;
    if (
      event.button !== 0 ||
      event.pointerType !== "mouse" ||
      onBar ||
      target?.closest(
        `button, a, input, select, textarea, [contenteditable], [role="button"], [role="dialog"], [role="separator"], [data-nopan]${ignore ? `, ${ignore}` : ""}`,
      )
    )
      return;
    drag = {
      x: event.clientX,
      y: event.clientY,
      left: area.scrollLeft,
      top: area.scrollTop,
      id: event.pointerId,
      moved: false,
      empty: !target?.closest("[data-tip], [data-id]"),
    };
  };
  const onPointerMove = (event: PointerEvent): void => {
    if (!drag) return;
    if (
      !drag.moved &&
      Math.hypot(event.clientX - drag.x, event.clientY - drag.y) >= PAN_THRESHOLD
    ) {
      drag.moved = true;
      area.setPointerCapture(drag.id);
      area.dataset["panning"] = "";
      // A selection begun by the press (before it moved) goes: a pan selects no text.
      window.getSelection()?.removeAllRanges();
    }
    if (drag.moved) {
      area.scrollLeft = drag.left - (event.clientX - drag.x);
      area.scrollTop = drag.top - (event.clientY - drag.y);
    }
  };
  const onPointerEnd = (): void => {
    drag = undefined;
    delete area.dataset["panning"];
  };
  const onPointerUp = (): void => {
    const click = drag && !drag.moved && drag.empty;
    onPointerEnd();
    if (click) onBackgroundClick()?.();
  };
  // A press that may pan starts no text selection (the rows' names and dates stay unselected).
  const onSelectStart = (event: Event): void => {
    if (drag) event.preventDefault();
  };
  area.addEventListener("pointerdown", onPointerDown);
  area.addEventListener("selectstart", onSelectStart);
  area.addEventListener("pointermove", onPointerMove);
  area.addEventListener("pointerup", onPointerUp);
  area.addEventListener("pointercancel", onPointerEnd);
  return () => {
    area.removeEventListener("pointerdown", onPointerDown);
    area.removeEventListener("selectstart", onSelectStart);
    area.removeEventListener("pointermove", onPointerMove);
    area.removeEventListener("pointerup", onPointerUp);
    area.removeEventListener("pointercancel", onPointerEnd);
  };
}

/**
 * Binds the scrolling area: measures it into the store; scrolls once per release to today (in the middle of what
 * the labels leave visible); ← and → move, Home goes to today; a drag on the empty background pans; Ctrl + wheel (or
 * a pinch) zooms by whole steps around the pointer, and the day under the pointer stays where it was.
 */
export function usePlannerScroll(
  ref: RefObject<HTMLDivElement | null>,
  options: Options,
): ScrollControls & { zoomTo: (step: number, cursorX?: number) => void } {
  const { store, releaseStart, pxPerWeek, today, releaseKey, ready } = options;
  const live = useRef({ ...options });
  live.current = { ...options };
  const pending = useRef<{ cursorX: number; oldPx: number; left: number } | undefined>(undefined);
  const scrolledFor = useRef<string | undefined>(undefined);
  const restoring = useRef(options.restore);
  const drawn = useRef(pxPerWeek);

  const measure = useCallback((): void => {
    const area = ref.current;
    if (area)
      store.set({
        left: area.scrollLeft,
        top: area.scrollTop,
        width: area.clientWidth,
        height: area.clientHeight,
      });
  }, [ref, store]);

  const toToday = useCallback(
    (smooth = false): void => {
      const area = ref.current;
      const state = live.current;
      if (!area || state.today === undefined) return;
      area.scrollTo({
        left: scrollToDay(state.today + 0.5, state.releaseStart, state.pxPerWeek, area.clientWidth),
        behavior: smooth && !skipMotion() ? "smooth" : "instant",
      });
    },
    [ref],
  );

  const moveDays = useCallback(
    (days: number): void => {
      const area = ref.current;
      if (!area) return;
      area.scrollBy({
        left: dayX(days, 0, live.current.pxPerWeek),
        behavior: skipMotion() ? "instant" : "smooth",
      });
    },
    [ref],
  );

  const zoomTo = useCallback(
    (next: number, cursorX?: number): void => {
      const area = ref.current;
      const state = live.current;
      const target = Math.max(0, Math.min(ZOOM_STEPS.length - 1, next));
      if (!area || target === state.step) return;
      pending.current = {
        cursorX: cursorX ?? LABEL_W + (area.clientWidth - LABEL_W) / 2,
        oldPx: state.pxPerWeek,
        left: area.scrollLeft,
      };
      state.setStep(target);
    },
    [ref],
  );

  // After the zoom is drawn: the day under the pointer is where it was.
  useLayoutEffect(() => {
    const area = ref.current;
    const zoom = pending.current;
    const before = drawn.current;
    drawn.current = pxPerWeek;
    if (area && zoom) {
      pending.current = undefined;
      area.scrollLeft = scrollAfterStep(zoom.left, zoom.cursorX, zoom.oldPx, pxPerWeek);
      measure();
    } else if (area && before !== pxPerWeek) {
      area.scrollLeft = (area.scrollLeft / before) * pxPerWeek;
      measure();
    }
  }, [ref, pxPerWeek, measure]);

  // The first scroll of a release: where the hidden tab left it, else today in the middle.
  useLayoutEffect(() => {
    if (ready && scrolledFor.current !== releaseKey) {
      scrolledFor.current = releaseKey;
      const area = ref.current;
      const back = restoring.current;
      restoring.current = undefined;
      area?.scrollTo(
        back?.release === releaseKey
          ? { left: back.left, top: back.top, behavior: "instant" }
          : {
              left:
                today === undefined
                  ? 0
                  : scrollToDay(today + 0.5, releaseStart, pxPerWeek, area.clientWidth),
              top: 0,
              behavior: "instant",
            },
      );
      measure();
    }
  }, [ready, releaseKey, today, releaseStart, pxPerWeek, ref, measure]);

  useEffect(() => {
    const area = ref.current;
    if (!area) return undefined;
    let frame: number | undefined;
    const onScroll = (): void => {
      frame ??= window.requestAnimationFrame(() => {
        frame = undefined;
        measure();
      });
    };
    area.addEventListener("scroll", onScroll, { passive: true });
    const observer =
      typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(onScroll);
    observer?.observe(area);
    measure();

    // Ctrl + wheel (a pinch is one): the deltas add up, and one step is taken past a notch.
    let wheel = 0;
    let reset: number | undefined;
    const onWheel = (event: WheelEvent): void => {
      // A bar of the Members capacity view took it (045/FR-009: Ctrl + wheel over bars never zooms).
      if (event.defaultPrevented) return;
      if (!isZoomWheel(event, "ctrl", IS_MAC)) return;
      event.preventDefault();
      const unit = [1, 33, 400].at(event.deltaMode) ?? 1;
      wheel += (event.deltaY || event.deltaX) * unit;
      window.clearTimeout(reset);
      reset = window.setTimeout(() => {
        wheel = 0;
      }, 250);
      if (Math.abs(wheel) >= 80) {
        const direction = wheel < 0 ? 1 : -1;
        wheel = 0;
        zoomTo(live.current.step + direction, event.clientX - area.getBoundingClientRect().left);
      }
    };
    area.addEventListener("wheel", onWheel, { passive: false });

    const detachPan = attachPan(area, () => live.current.onBackgroundClick);

    // Home goes to today.
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.target !== area || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "Home") {
        event.preventDefault();
        toToday(true);
      }
    };
    area.addEventListener("keydown", onKeyDown);
    return () => {
      area.removeEventListener("scroll", onScroll);
      area.removeEventListener("wheel", onWheel);
      detachPan();
      area.removeEventListener("keydown", onKeyDown);
      observer?.disconnect();
      window.clearTimeout(reset);
      if (frame !== undefined) window.cancelAnimationFrame(frame);
    };
  }, [ref, measure, toToday, zoomTo, ready]);

  return { toToday, moveDays, zoomTo };
}
