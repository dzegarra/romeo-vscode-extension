// The drag of a card over the People board (035/FR-015; old People drop): what is under the pointer, the lane dashed
// with its words, Escape cancels, the edges scroll. What a drop does is `capacityDrop.ts`'s decision.
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type RefObject,
} from "react";
import type { PeopleDrop } from "../components/PeopleBoard/PeopleBoard.tsx";
import { dropOutcome, type DropItem, type DropLane, type DropOutcome } from "./capacityDrop.ts";
import { edgeScroll, followLockedPress } from "./usePlannerDrag.ts";
import type { CapacityMode } from "../../core/planner/people/settings.ts";

const DRAG_THRESHOLD = 4;

export interface CapacityDragOptions {
  /** Unlocked, no dialog and no write running. */
  enabled: boolean;
  /** Not enabled because of the lock: a drag of a card says so through `onLockedDrag` (059/FR-011). */
  locked?: boolean;
  /** A card was dragged, or dropped, on a locked plan: the pointer's place in the viewport. */
  onLockedDrag?: (point: { x: number; y: number }) => void;
  /** The scrolling area. */
  area: RefObject<HTMLElement | null>;
  mode: CapacityMode | undefined;
  lanes: ReadonlyMap<string, DropLane> | undefined;
  itemOf: (id: number) => (DropItem & { title: string }) | undefined;
  nameOf: (person: string) => string;
  onAssign: (id: number, person: string | undefined, sprint: string) => void;
  onMove: (id: number, team: string, sprint: string) => void;
}

export interface CapacityDrag {
  /** Pass to the board's cards. */
  onDragStart: (id: number, event: PointerEvent<HTMLElement>) => void;
  /** The card in the hand and where it would land; none: idle. */
  dragging: { id: number; drop?: PeopleDrop } | undefined;
  /** The card that follows the pointer: the page draws it. */
  ghost: { ref: RefObject<HTMLDivElement | null>; title: string; width: number } | undefined;
}

/** The lane and the cell under a point of the screen. */
function cellAt(point: { x: number; y: number }): { lane: string; col: number } | undefined {
  const lane = document
    .elementsFromPoint(point.x, point.y)
    .find((el): el is HTMLElement => el instanceof HTMLElement && el.dataset["lane"] !== undefined);
  if (!lane?.dataset["lane"]) return undefined;
  const cell = [...lane.querySelectorAll<HTMLElement>("[data-cell]")].find((el) => {
    const box = el.getBoundingClientRect();
    return point.x >= box.left && point.x < box.right;
  });
  return cell ? { lane: lane.dataset["lane"], col: Number(cell.dataset["cell"]) } : undefined;
}

/** The click that follows a drop is not a click on what is under the pointer. */
function swallowClick(): void {
  const swallow = (click: Event): void => {
    click.stopPropagation();
    click.preventDefault();
  };
  window.addEventListener("click", swallow, { capture: true, once: true });
  window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 60);
}

export function useCapacityDrag(options: CapacityDragOptions): CapacityDrag {
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });
  const [state, setState] = useState<{ id: number; title: string; width: number } | undefined>();
  const [drop, setDrop] = useState<PeopleDrop | undefined>();
  const ghostRef = useRef<HTMLDivElement>(null);
  const stop = useRef<(() => void) | undefined>(undefined);
  useEffect(
    () => () => {
      stop.current?.();
    },
    [],
  );

  const onDragStart = useCallback((id: number, event: PointerEvent<HTMLElement>): void => {
    const found = latest.current.itemOf(id);
    if (!found) return;
    if (!latest.current.enabled) {
      if (latest.current.locked)
        stop.current = followLockedPress(event, (point) => {
          if (latest.current.locked) latest.current.onLockedDrag?.(point);
        });
      return;
    }
    const card = event.currentTarget.getBoundingClientRect();
    const grab = { x: event.clientX - card.left, y: event.clientY - card.top };
    const press = { x: event.clientX, y: event.clientY };
    let pointer = press;
    let started = false;
    let frame: number | undefined;
    let outcome: DropOutcome = { kind: "none" };

    const look = (): void => {
      const o = latest.current;
      const at = cellAt(pointer);
      const lane = at ? o.lanes?.get(at.lane) : undefined;
      outcome = at && lane ? dropOutcome(o.mode, found, lane, at.col, o.nameOf) : { kind: "none" };
      const next: PeopleDrop | undefined =
        at && outcome.kind !== "none"
          ? {
              lane: at.lane,
              col: at.col,
              refused: outcome.kind === "refused",
              label: outcome.label,
            }
          : undefined;
      // Drawn again only when what is under the pointer changes.
      setDrop((prev) =>
        prev?.lane === next?.lane &&
        prev?.col === next?.col &&
        prev?.label === next?.label &&
        prev?.refused === next?.refused
          ? prev
          : next,
      );
    };
    const place = (): void => {
      const ghost = ghostRef.current;
      if (ghost)
        ghost.style.transform = `translate(${String(pointer.x - grab.x)}px, ${String(pointer.y - grab.y)}px)`;
      look();
    };
    const listeners = {
      move: (_e: globalThis.PointerEvent): void => undefined,
      up: (): void => undefined,
      key: (_e: KeyboardEvent): void => undefined,
    };
    const finish = (): void => {
      window.removeEventListener("pointermove", listeners.move);
      window.removeEventListener("pointerup", listeners.up);
      window.removeEventListener("pointercancel", finish);
      window.removeEventListener("keydown", listeners.key, true);
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      latest.current.area.current?.removeAttribute("data-dragging");
      stop.current = undefined;
      setState(undefined);
      setDrop(undefined);
    };
    const scrollLoop = (): void => {
      const area = latest.current.area.current;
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
    listeners.move = (move) => {
      pointer = { x: move.clientX, y: move.clientY };
      if (!started) {
        if (Math.hypot(pointer.x - press.x, pointer.y - press.y) < DRAG_THRESHOLD) return;
        started = true;
        latest.current.area.current?.setAttribute("data-dragging", "");
        // The few pixels before the drag starts may have begun a selection: none is left.
        window.getSelection()?.removeAllRanges();
        setState({ id, title: found.title, width: Math.min(card.width, 320) });
        frame = window.requestAnimationFrame(scrollLoop);
      }
      place();
    };
    listeners.up = () => {
      const wasStarted = started;
      look();
      const result = outcome;
      finish();
      if (!wasStarted) return;
      swallowClick();
      // The plan may have locked while the card was in the hand: nothing is written.
      if (!latest.current.enabled) {
        if (latest.current.locked) latest.current.onLockedDrag?.(pointer);
        return;
      }
      if (result.kind === "assign") latest.current.onAssign(id, result.person, result.sprint);
      else if (result.kind === "move") latest.current.onMove(id, result.team, result.sprint);
    };
    listeners.key = (key) => {
      if (key.key === "Escape") {
        key.preventDefault();
        key.stopPropagation();
        finish();
      }
    };
    window.addEventListener("pointermove", listeners.move);
    window.addEventListener("pointerup", listeners.up);
    window.addEventListener("pointercancel", finish);
    window.addEventListener("keydown", listeners.key, true);
    stop.current = finish;
  }, []);

  return {
    onDragStart,
    dragging: state ? { id: state.id, ...(drop ? { drop } : {}) } : undefined,
    ghost: state ? { ref: ghostRef, title: state.title, width: state.width } : undefined,
  };
}
