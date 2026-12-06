// Dragging a new link from the handle of a card onto another card (034 FR-002/FR-003; old `usePlannerLinkDrag`,
// PLANNER-85): a line follows the pointer, the card under it lights up, the edges of the board scroll it, Esc cancels.
// What can be linked is the host's decision (`linkDrop`); only requirement and bug cards are targets here.
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type PointerEvent,
  type RefObject,
} from "react";
import { edgeScroll } from "./usePlannerDrag.ts";

/** Pixels the pointer moves before a press on the handle becomes a drag. */
const THRESHOLD = 4;

const TARGET_ATTRIBUTE = "data-link-target";

export interface LinkDragState {
  from: number;
  /** Where the line starts (the handle) and ends (the pointer), in viewport pixels. */
  x0: number;
  y0: number;
  x: number;
  y: number;
  /** The card under the pointer, when there is one other than the source. */
  target?: number;
}

/** The link being dragged as a store: only the line that draws it (and the handles that hide) subscribe. */
export class LinkStore {
  state: LinkDragState | undefined;
  private readonly listeners = new Set<() => void>();

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  set(state: LinkDragState | undefined): void {
    this.state = state;
    this.listeners.forEach((listener) => {
      listener();
    });
  }
}

export function useLinkDragState(store: LinkStore): LinkDragState | undefined {
  return useSyncExternalStore(store.subscribe, () => store.state);
}

export interface LinkDragOptions {
  /** The scrolling area: its edges scroll it while the pointer rests there. */
  area?: RefObject<HTMLElement | null>;
  /** Unlocked, no write running and no link card open. */
  enabled: boolean;
  /** Released over another card: `from` and `to` go to the host (`linkDrop`). */
  onLink: (from: number, to: number, at: { x: number; y: number }) => void;
  /** The press became a drag. */
  onStart?: () => void;
  /** The drag ended with Esc (or the window lost the pointer): no link. */
  onCancel?: () => void;
}

/** The item card under a point, when it is not the source (a Feature or Epic card is no target). */
function cardAt(x: number, y: number, from: number): HTMLElement | undefined {
  const found = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-tip="item"]');
  return found && Number(found.dataset["id"]) !== from ? found : undefined;
}

export function usePlannerLinkDrag(
  store: LinkStore,
  options: LinkDragOptions,
): (from: number, event: PointerEvent<HTMLElement>) => void {
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });
  const stop = useRef<(() => void) | undefined>(undefined);
  useEffect(
    () => () => {
      stop.current?.();
    },
    [],
  );

  return useCallback(
    (from: number, event: PointerEvent<HTMLElement>): void => {
      if (!latest.current.enabled || stop.current) return;
      const handle = event.currentTarget.getBoundingClientRect();
      const start = { x: handle.left + handle.width / 2, y: handle.top + handle.height / 2 };
      const press = { x: event.clientX, y: event.clientY };
      // The start stays on the source card while the board scrolls under it: it moves back by what the area scrolled.
      const scrolled = (): { left: number; top: number } => {
        const area = latest.current.area?.current;
        return { left: area?.scrollLeft ?? 0, top: area?.scrollTop ?? 0 };
      };
      const origin = scrolled();
      let pointer = press;
      let started = false;
      let frame: number | undefined;
      let marked: HTMLElement | undefined;
      const mark = (next: HTMLElement | undefined): void => {
        if (next !== marked) {
          marked?.removeAttribute(TARGET_ATTRIBUTE);
          next?.setAttribute(TARGET_ATTRIBUTE, "");
          marked = next;
        }
      };
      const listeners = {
        move: (_event: globalThis.PointerEvent): void => undefined,
        up: (_event: globalThis.PointerEvent): void => undefined,
        key: (_event: KeyboardEvent): void => undefined,
        cancel: (): void => undefined,
      };
      const finish = (): void => {
        window.removeEventListener("pointermove", listeners.move);
        window.removeEventListener("pointerup", listeners.up);
        window.removeEventListener("pointercancel", listeners.cancel);
        window.removeEventListener("keydown", listeners.key, true);
        if (frame !== undefined) window.cancelAnimationFrame(frame);
        mark(undefined);
        latest.current.area?.current?.removeAttribute("data-dragging");
        stop.current = undefined;
        store.set(undefined);
      };
      const place = (): void => {
        const card = cardAt(pointer.x, pointer.y, from);
        mark(card);
        const now = scrolled();
        store.set({
          from,
          x0: start.x - (now.left - origin.left),
          y0: start.y - (now.top - origin.top),
          x: pointer.x,
          y: pointer.y,
          ...(card ? { target: Number(card.dataset["id"]) } : {}),
        });
      };
      // The edges scroll the board while the pointer rests there, up and down too: a link often goes to another lane.
      const scrollLoop = (): void => {
        const area = latest.current.area?.current;
        if (area) {
          const step = edgeScroll(pointer, area.getBoundingClientRect());
          if (step.x !== 0 || step.y !== 0) {
            area.scrollLeft += step.x;
            area.scrollTop += step.y;
            place();
          }
        }
        frame = window.requestAnimationFrame(scrollLoop);
      };
      const cancel = (): void => {
        const was = started;
        finish();
        if (was) latest.current.onCancel?.();
      };
      listeners.move = (move) => {
        pointer = { x: move.clientX, y: move.clientY };
        if (!started) {
          if (Math.hypot(pointer.x - press.x, pointer.y - press.y) < THRESHOLD) return;
          started = true;
          // As for a card drag: no hover card on the cards the line passes over, one would cover them.
          latest.current.area?.current?.setAttribute("data-dragging", "");
          latest.current.onStart?.();
          frame = window.requestAnimationFrame(scrollLoop);
        }
        place();
      };
      listeners.up = (up) => {
        const card = started ? cardAt(up.clientX, up.clientY, from) : undefined;
        finish();
        if (card)
          latest.current.onLink(from, Number(card.dataset["id"]), { x: up.clientX, y: up.clientY });
      };
      listeners.cancel = cancel;
      listeners.key = (key) => {
        if (key.key === "Escape") {
          key.preventDefault();
          key.stopPropagation();
          cancel();
        }
      };
      window.addEventListener("pointermove", listeners.move);
      window.addEventListener("pointerup", listeners.up);
      window.addEventListener("pointercancel", listeners.cancel);
      window.addEventListener("keydown", listeners.key, true);
      stop.current = finish;
    },
    [store],
  );
}
