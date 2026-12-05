// The drag of a requirement or a bug to another sprint of its lane (032 T027; old `usePlannerDrag`, PLANNER-70): where the
// card is, what is under it, Escape cancels, the edges of the board scroll. What is allowed is `drop.ts`'s decision.
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type PointerEvent,
  type RefObject,
} from "react";
import type { CadenceSprint } from "../../core/planner/cadences.ts";
import type { Day } from "../../core/planner/dates.ts";
import { dayUnder } from "../../core/planner/geometry.ts";
import { dropTarget } from "../../core/planner/drop.ts";
import { cadenceSlots } from "../../core/planner/slots.ts";
import type { TeamSprint } from "../../core/planner/release.ts";
import type { DragGhostBox, DropView } from "../components/DragLayer/DragLayer.tsx";
import type { PlanItem } from "../plannerProtocol.ts";

/** Pixels the pointer moves before a press becomes a drag. */
const DRAG_THRESHOLD = 4;
/** The band at the edge of the board that scrolls it, and the pixels per frame at the very edge. */
const EDGE = 48;
const EDGE_STEP = 18;

export interface DragSubject {
  id: number;
  title: string;
}

/**
 * The drag as a store: the card follows every move of the pointer, but the drop (the board's highlight) changes only
 * with the sprint under it, so the board is drawn again only then.
 */
export class DragStore {
  /** The item in the hand; none when idle. */
  id: number | undefined;
  /** The card and its label: a new object for every move. */
  ghost: (DragGhostBox & { view?: DropView }) | undefined;
  /** What a drop would do: the same object while the sprint under the pointer is the same. */
  drop: DropView | undefined;
  private readonly listeners = new Set<() => void>();

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  set(id: number | undefined, ghost: DragStore["ghost"], drop: DropView | undefined): void {
    this.id = id;
    this.ghost = ghost;
    const same =
      this.drop !== undefined &&
      drop !== undefined &&
      this.drop.lane === drop.lane &&
      this.drop.headerDay === drop.headerDay &&
      this.drop.zone?.from === drop.zone?.from &&
      this.drop.zone?.to === drop.zone?.to &&
      this.drop.refused === drop.refused &&
      this.drop.text === drop.text;
    if (!same) this.drop = drop;
    this.listeners.forEach((listener) => {
      listener();
    });
  }
}

/** A value of the drag: the component renders again only when it changes. */
export function useDragValue<T>(store: DragStore, select: (store: DragStore) => T): T {
  return useSyncExternalStore(store.subscribe, () => select(store));
}

/** What a sprint's path ends with: the page knows sprints by name, so the item's iteration is compared by its last name. */
const lastName = (path: string): string => path.trim().split("\\").pop() ?? "";

const teamSprints = (lane: string, sprints: readonly CadenceSprint[]): TeamSprint[] =>
  sprints.map((s) => ({
    team: lane,
    // The page has the names, not the paths: "already there" compares the name with the item's last name.
    path: s.label,
    name: s.label,
    start: s.start,
    end: s.end,
    ...(s.projected ? { projected: true as const } : {}),
  }));

export interface DropQuery {
  /** The item, from the plan. */
  item: Pick<PlanItem, "lane" | "iterationPath">;
  /** The team's sprints of each lane. */
  sprintsOf: (lane: string) => readonly CadenceSprint[];
  releaseStart: Day;
  pxPerWeek: number;
}

/** What a drop at a point of the screen would do; none when no lane is under it. */
export function dropViewAt(
  query: DropQuery,
  point: { x: number; y: number },
  doc: Document = document,
): DropView | undefined {
  const lane = doc
    .elementsFromPoint(point.x, point.y)
    .find((el): el is HTMLElement => el instanceof HTMLElement && el.dataset["lane"] !== undefined);
  const name = lane?.dataset["lane"];
  const body = lane?.parentElement;
  if (name === undefined || !body) return undefined;
  const day = dayUnder(
    point.x - body.getBoundingClientRect().left,
    query.releaseStart,
    query.pxPerWeek,
  );
  const sprints = query.sprintsOf(name);
  const result = dropTarget({
    lane: name,
    sprints: teamSprints(name, sprints),
    day,
    item: { lane: query.item.lane, iterationPath: lastName(query.item.iterationPath) },
  });
  const gap = result.highlight
    ? undefined
    : cadenceSlots(sprints).gaps.find((g) => day >= g.from && day < g.to);
  const zone = result.highlight ?? gap;
  return {
    lane: name,
    day,
    ...(zone ? { zone: { from: zone.from, to: zone.to } } : {}),
    headerDay: result.highlight?.from ?? day,
    refused: result.refused !== undefined,
    text: result.refused ?? result.label ?? "",
  };
}

export interface PlannerDragOptions {
  /** The scrolling area (it scrolls at its edges). */
  area: RefObject<HTMLElement | null>;
  /** Unlocked, no dialog and no write running. */
  enabled: boolean;
  /** The plan's item, to know its lane and sprint. */
  itemOf: (id: number) => (DropQuery["item"] & { title: string }) | undefined;
  sprintsOf: DropQuery["sprintsOf"];
  releaseStart: Day;
  pxPerWeek: number;
  /** Dropped where it can land: `drop {id, lane, day}`. */
  onDrop: (id: number, lane: string, day: Day) => void;
  /** A drag started: the idle time of the lock starts again. */
  onStart?: () => void;
}

/** The click that follows a drop is not a click on what is under the pointer. */
function swallowClick(): void {
  const swallow = (click: Event): void => {
    click.stopPropagation();
    click.preventDefault();
  };
  window.addEventListener("click", swallow, { capture: true, once: true });
  window.setTimeout(() => {
    window.removeEventListener("click", swallow, { capture: true });
  }, 60);
}

/** The pixels to scroll at a point near the edges of the area. */
export function edgeScroll(
  point: { x: number; y: number },
  box: { left: number; right: number; top: number; bottom: number },
): { x: number; y: number } {
  const push = (value: number, min: number, max: number): number =>
    value < min + EDGE
      ? -Math.ceil((EDGE_STEP * (min + EDGE - Math.max(value, min - EDGE))) / EDGE)
      : value > max - EDGE
        ? Math.ceil((EDGE_STEP * (Math.min(value, max + EDGE) - (max - EDGE))) / EDGE)
        : 0;
  return { x: push(point.x, box.left, box.right), y: push(point.y, box.top, box.bottom) };
}

/** Returns what an item card calls on pointer down. */
export function usePlannerDrag(
  store: DragStore,
  options: PlannerDragOptions,
): (id: number, event: PointerEvent<HTMLElement>) => void {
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
    (id: number, event: PointerEvent<HTMLElement>): void => {
      const item = latest.current.itemOf(id);
      if (!latest.current.enabled || !item) return;
      const card = event.currentTarget.getBoundingClientRect();
      const grab = { x: event.clientX - card.left, y: event.clientY - card.top };
      const press = { x: event.clientX, y: event.clientY };
      let pointer = press;
      let started = false;
      let frame: number | undefined;

      const view = (): DropView | undefined => {
        const o = latest.current;
        return dropViewAt(
          { item, sprintsOf: o.sprintsOf, releaseStart: o.releaseStart, pxPerWeek: o.pxPerWeek },
          pointer,
        );
      };
      const place = (): void => {
        const drop = view();
        store.set(
          id,
          {
            left: pointer.x - grab.x,
            top: pointer.y - grab.y,
            width: Math.min(card.width, 320),
            title: item.title,
            ...(drop ? { view: drop } : {}),
          },
          drop,
        );
      };
      const listeners = {
        move: (_event: globalThis.PointerEvent): void => undefined,
        up: (): void => undefined,
        key: (_event: KeyboardEvent): void => undefined,
      };
      const finish = (): void => {
        window.removeEventListener("pointermove", listeners.move);
        window.removeEventListener("pointerup", listeners.up);
        window.removeEventListener("pointercancel", finish);
        window.removeEventListener("keydown", listeners.key, true);
        if (frame !== undefined) window.cancelAnimationFrame(frame);
        latest.current.area.current?.removeAttribute("data-dragging");
        stop.current = undefined;
        store.set(undefined, undefined, undefined);
      };
      // The edges of the area scroll while the pointer rests there.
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
          latest.current.onStart?.();
          frame = window.requestAnimationFrame(scrollLoop);
        }
        place();
      };
      listeners.up = () => {
        const wasStarted = started;
        const drop = view();
        finish();
        if (!wasStarted) return;
        swallowClick();
        if (drop && !drop.refused) latest.current.onDrop(id, drop.lane, drop.day);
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
    },
    [store],
  );
}
