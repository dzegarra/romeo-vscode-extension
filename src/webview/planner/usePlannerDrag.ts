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
import { teamSprintsInOrder, type CadenceSprint } from "../../core/planner/cadences.ts";
import type { Day } from "../../core/planner/dates.ts";
import { dayUnder } from "../../core/planner/geometry.ts";
import { dropTarget, featureDropTarget, sprintAtDay } from "../../core/planner/drop.ts";
import { landingOf, movesWithFeature } from "../../core/planner/featureShift.ts";
import { checkGroupDrop, type GroupItem } from "../../core/planner/multiMove.ts";
import { needsOf, type SprintNeeds } from "../../core/planner/needs.ts";
import { groupOf } from "../../core/planner/picks.ts";
import { cadenceSlots } from "../../core/planner/slots.ts";
import { listed } from "../../core/planner/sprintDrafts.ts";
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
  /** The picked cards dragged together (the dragged one first); the same array all the drag long. */
  group: readonly number[] | undefined;
  private readonly listeners = new Set<() => void>();

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  set(
    id: number | undefined,
    ghost: DragStore["ghost"],
    drop: DropView | undefined,
    group?: readonly number[],
  ): void {
    this.id = id;
    this.group = group;
    this.ghost = ghost;
    const same =
      this.drop !== undefined &&
      drop !== undefined &&
      this.drop.lane === drop.lane &&
      this.drop.headerDay === drop.headerDay &&
      this.drop.zone?.from === drop.zone?.from &&
      this.drop.zone?.to === drop.zone?.to &&
      this.drop.parent?.id === drop.parent?.id &&
      this.drop.refused === drop.refused &&
      JSON.stringify(this.drop.lanes) === JSON.stringify(drop.lanes) &&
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

/** With the lane's cadence (`Cadence.key`), a drop may ask for its projected sprints (040/FR-015). */
const teamSprints = (
  lane: string,
  sprints: readonly CadenceSprint[],
  cadence?: string,
): TeamSprint[] =>
  sprints.map((s) => ({
    team: lane,
    // The page has the names, not the paths: "already there" compares the name with the item's last name.
    path: s.label,
    name: s.label,
    start: s.start,
    end: s.end,
    ...(s.projected ? { projected: true as const } : {}),
    ...(s.projected && cadence !== undefined ? { cadence: { key: cadence, start: s.start } } : {}),
  }));

/** "Drop to create Sprint 8 and Sprint 9…": the projected sprints a drop needs, numbered when one has no name. */
function createText({ starts }: SprintNeeds, sprints: readonly TeamSprint[]): string {
  const names = starts.map(
    (start) => sprints.find((s) => s.projected && s.start === start)?.name ?? "",
  );
  if (names.every(Boolean)) return `Drop to create ${listed(names)}\u2026`;
  return names.length > 1
    ? `Drop to create the next ${String(names.length)} sprints\u2026`
    : "Drop to create the next sprint\u2026";
}

/**
 * What the items of a dragged Feature card need, `by` sprints on: not only the sprint under the pointer. The same
 * rules as the host's `shiftFeature`, on the plan's items.
 */
function featureShiftNeeds(
  items: NonNullable<DropQuery["shifting"]>,
  sprints: readonly TeamSprint[],
  by: number,
  lane: string,
): { refused?: string; needs?: SprintNeeds } {
  const ordered = teamSprintsInOrder(sprints);
  const landed: TeamSprint[] = [];
  for (const item of items) {
    const name = lastName(item.iterationPath);
    const at = ordered.findIndex((s) => !s.projected && s.name === name);
    const proposed = item.category === "Proposed";
    const landing = landingOf(ordered, { id: item.id, proposed, at }, by, lane);
    if ("refused" in landing) return landing;
    if ("to" in landing) landed.push(landing.to);
  }
  // One lane is in one cadence: "several" cannot happen.
  const needs = needsOf(landed);
  return typeof needs === "object" ? { needs } : {};
}

export interface DropQuery {
  /** The item, from the plan. */
  item: Pick<PlanItem, "lane" | "iterationPath"> &
    Partial<Pick<PlanItem, "id" | "parentId" | "wholeRelease">>;
  /** The title of a Feature card, for the label "Parent: #id title". */
  titleOf?: (id: number) => string | undefined;
  /** A Feature card is in the hand: the day it was grabbed at (the item's lane is the card's lane). */
  grabDay?: Day;
  /** The team's sprints of each lane. */
  sprintsOf: (lane: string) => readonly CadenceSprint[];
  /** The `Cadence.key` of a lane. Without it, a drop on a projected sprint is refused. */
  cadenceOf?: (lane: string) => string | undefined;
  /** A Feature card is in the hand: its requirements and bugs of the lane. */
  shifting?: readonly Pick<PlanItem, "id" | "iterationPath" | "category">[];
  releaseStart: Day;
  pxPerWeek: number;
  /** Picked cards dragged together (033 FR-010): their ids, the dragged one first, and each one's lane and sprint. */
  group?: { ids: readonly number[]; itemOf: (id: number) => DropQuery["item"] | undefined };
}

/** The lane element under a point of the screen. */
const laneAt = (point: { x: number; y: number }, doc: Document): HTMLElement | undefined =>
  doc
    .elementsFromPoint(point.x, point.y)
    .find((el): el is HTMLElement => el instanceof HTMLElement && el.dataset["lane"] !== undefined);

/** The day under a point of the board; none when it is not over a lane. */
export function dayAtPoint(
  point: { x: number; y: number },
  releaseStart: Day,
  pxPerWeek: number,
  doc: Document = document,
): Day | undefined {
  const body = laneAt(point, doc)?.parentElement;
  return body
    ? dayUnder(point.x - body.getBoundingClientRect().left, releaseStart, pxPerWeek)
    : undefined;
}

/** The Feature card under a point: its id (the cards of the old `featureTarget`, PLANNER-193). */
function featureAt(point: { x: number; y: number }, doc: Document): number | undefined {
  const el = doc
    .elementsFromPoint(point.x, point.y)
    .find((e): e is HTMLElement => e instanceof HTMLElement && e.dataset["tip"] === "feature");
  const id = Number(el?.dataset["id"]);
  return Number.isInteger(id) && id > 0 ? id : undefined;
}

/**
 * What a requirement or bug over a Feature card would do (033 FR-007; old `targetText`): "Parent: #id title", plus
 * " · to <team>" in another lane, or why not. The sprint it would land in is checked here as far as the page knows;
 * the host checks the rest (`parentDrop`). Its own Feature card in its own lane is no target.
 */
export function parentView(
  query: DropQuery,
  featureId: number,
  lane: string,
  day: Day,
): DropView | undefined {
  const { item } = query;
  const teamChange = item.lane !== lane;
  if (!teamChange && item.parentId === featureId) return undefined;
  const parent = { id: featureId };
  const refuse = (text: string): DropView => ({
    lane,
    day,
    headerDay: day,
    refused: true,
    text,
    parent,
  });
  // An item in the release iteration keeps it (060/FR-013).
  if (teamChange && !item.wholeRelease) {
    const current = query
      .sprintsOf(item.lane ?? "")
      .find((x) => x.label === lastName(item.iterationPath));
    if (current) {
      const to = sprintAtDay(teamSprints(lane, query.sprintsOf(lane)), current.start);
      const id = `#${String(item.id ?? "")}`;
      if (!to) return refuse(`${id}: ${lane} has no sprint on ${current.label}'s first day.`);
      if (to.projected) return refuse(`${id}: ${to.name} is not created yet.`);
    }
  }
  const title = query.titleOf?.(featureId) ?? "";
  const where = teamChange ? ` \u00b7 to ${lane}` : "";
  return {
    lane,
    day,
    headerDay: day,
    refused: false,
    text:
      item.parentId === featureId
        ? `Same parent${where}`
        : `Parent: #${String(featureId)} ${title}${where}`.replace("  ", " "),
    parent,
  };
}

/** Several picked cards over a Feature card: the first that would be refused refuses all; the label counts them. */
function groupParentView(
  query: DropQuery,
  featureId: number,
  lane: string,
  day: Day,
  first: DropView,
): DropView {
  const ids = query.group?.ids ?? [];
  if (first.refused) return first;
  for (const id of ids) {
    const other = query.group?.itemOf(id);
    if (!other) continue;
    const view = parentView({ ...query, item: { ...other, id } }, featureId, lane, day);
    if (view?.refused) return view;
  }
  return { ...first, text: `${first.text} \u00b7 ${String(ids.length)} items` };
}

/** Several picked cards over a day: the sprint of each involved lane (once per lane), or the one refusal. */
function groupSprintView(query: DropQuery, base: DropView, day: Day): DropView {
  const ids = query.group?.ids ?? [];
  const items = new Map<number, GroupItem>();
  for (const id of ids) {
    const item = query.group?.itemOf(id);
    if (item?.lane)
      items.set(id, { id, lane: item.lane, iterationPath: lastName(item.iterationPath) });
  }
  const names = [...new Set([...items.values()].map((i) => i.lane))];
  const all = names.flatMap((name) =>
    teamSprints(name, query.sprintsOf(name), query.cadenceOf?.(name)),
  );
  const check = checkGroupDrop(ids, items, all, day);
  const refused = check.refusal !== undefined;
  const lanes = names.map((name) => {
    const sprints = query.sprintsOf(name);
    const target = dropTarget({
      lane: name,
      sprints: teamSprints(name, sprints, query.cadenceOf?.(name)),
      day,
      item: { lane: name, iterationPath: "" },
    });
    const gap = target.highlight
      ? undefined
      : cadenceSlots(sprints).gaps.find((g) => day >= g.from && day < g.to);
    const zone = target.highlight ?? gap;
    return {
      lane: name,
      ...(zone ? { zone: { from: zone.from, to: zone.to } } : {}),
      headerDay: target.highlight?.from ?? day,
    };
  });
  const sprintNames = [...new Set(check.moves.map((m) => m.sprint.name))];
  const text =
    check.refusal ??
    (check.needs
      ? createText(check.needs, all)
      : `Drop: ${sprintNames.length === 1 ? `${sprintNames[0] ?? ""} \u00b7 ` : ""}${String(ids.length)} items${
          check.stays.length ? ` (${String(check.stays.length)} already there)` : ""
        }`);
  return { ...base, refused, text, lanes };
}

/** What a drop at a point of the screen would do; none when no lane is under it. */
export function dropViewAt(
  query: DropQuery,
  point: { x: number; y: number },
  doc: Document = document,
): DropView | undefined {
  const lane = laneAt(point, doc);
  const name = lane?.dataset["lane"];
  const body = lane?.parentElement;
  if (name === undefined || !body) return undefined;
  const day = dayUnder(
    point.x - body.getBoundingClientRect().left,
    query.releaseStart,
    query.pxPerWeek,
  );
  const featureId = query.grabDay === undefined ? featureAt(point, doc) : undefined;
  if (featureId !== undefined) {
    const view = parentView(query, featureId, name, day);
    if (view) return query.group ? groupParentView(query, featureId, name, day, view) : view;
  }
  const sprints = query.sprintsOf(name);
  const mine = teamSprints(name, sprints, query.cadenceOf?.(name));
  const result =
    query.grabDay === undefined
      ? dropTarget({
          lane: name,
          sprints: mine,
          day,
          item: { lane: query.item.lane, iterationPath: lastName(query.item.iterationPath) },
        })
      : featureDropTarget({
          lane: name,
          sprints: mine,
          grabDay: query.grabDay,
          day,
          feature: { lane: query.item.lane ?? "" },
        });
  let refused = result.refused;
  let needs = result.needs;
  // A Feature shift needs where its items land, which is not the sprint under the pointer.
  if (refused === undefined && "by" in result && typeof result.by === "number") {
    ({ refused, needs } = featureShiftNeeds(query.shifting ?? [], mine, result.by, name));
  }
  const gap = result.highlight
    ? undefined
    : cadenceSlots(sprints).gaps.find((g) => day >= g.from && day < g.to);
  const zone = result.highlight ?? gap;
  const view: DropView = {
    lane: name,
    day,
    ...(zone ? { zone: { from: zone.from, to: zone.to } } : {}),
    headerDay: result.highlight?.from ?? day,
    refused: refused !== undefined,
    text: refused ?? (needs ? createText(needs, mine) : (result.label ?? "")),
  };
  return query.group && query.grabDay === undefined ? groupSprintView(query, view, day) : view;
}

export interface PlannerDragOptions {
  /** The scrolling area (it scrolls at its edges). */
  area: RefObject<HTMLElement | null>;
  /** Unlocked, no dialog and no write running. */
  enabled: boolean;
  /** Not enabled because of the lock: a drag of a card says so through `onLockedDrag` (059/FR-011). */
  locked?: boolean;
  /** A card was dragged, or dropped, on a locked plan: the pointer's place in the viewport. */
  onLockedDrag?: (point: { x: number; y: number }) => void;
  /** The plan's item, to know its lane and sprint. */
  itemOf: (id: number) => (DropQuery["item"] & { title: string }) | undefined;
  sprintsOf: DropQuery["sprintsOf"];
  cadenceOf?: DropQuery["cadenceOf"];
  /** The plan's items: those a dragged Feature card shifts are picked at the grab. */
  items?: () => Iterable<PlanItem>;
  releaseStart: Day;
  pxPerWeek: number;
  /** The cards picked with Shift + click. */
  picked?: ReadonlySet<number>;
  /** Whether a picked card can move with the dragged one (a requirement or a bug of a lane). */
  movable?: (id: number) => boolean;
  /** Several picked cards dropped on a day: `dropSeveral {ids, day}`. */
  onDropSeveral?: (ids: number[], day: Day) => void;
  /** Dropped on a Feature card: `dropOnFeature {ids, featureId, lane}`. */
  onDropOnFeature?: (ids: number[], featureId: number, lane: string) => void;
  /** Dropped where it can land: `drop {id, lane, day}`. */
  onDrop: (id: number, lane: string, day: Day) => void;
  /** A Feature card dropped where it can shift: `dropFeature {featureId, lane, grabDay, day}`. */
  onDropFeature: (featureId: number, lane: string, grabDay: Day, day: Day) => void;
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

/**
 * A press on a card of a locked plan: nothing follows the pointer. Once it has moved as far as a drag needs,
 * `onDrag` is told where it is and the click that follows is swallowed. Returns the cleanup.
 */
export function followLockedPress(
  press: { clientX: number; clientY: number },
  onDrag: (point: { x: number; y: number }) => void,
): () => void {
  let dragged = false;
  const move = (event: globalThis.PointerEvent): void => {
    const distance = Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY);
    if (dragged || distance < DRAG_THRESHOLD) return;
    dragged = true;
    window.getSelection()?.removeAllRanges();
    onDrag({ x: event.clientX, y: event.clientY });
  };
  // The card does not move, so the pointer must not select text on its way.
  const select = (event: Event): void => event.preventDefault();
  const finish = (): void => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", finish);
    window.removeEventListener("selectstart", select);
  };
  const up = (): void => {
    finish();
    if (dragged) swallowClick();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", finish);
  window.addEventListener("selectstart", select);
  return finish;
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

/**
 * Returns what a card calls on pointer down: an item card with `(id, event)`, a Feature card with its lane as well
 * (it is drawn in each lane it has items in).
 */
export function usePlannerDrag(
  store: DragStore,
  options: PlannerDragOptions,
): (id: number, event: PointerEvent<HTMLElement>, featureLane?: string) => void {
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
    (id: number, event: PointerEvent<HTMLElement>, featureLane?: string): void => {
      const found = latest.current.itemOf(id);
      if (!found) return;
      if (!latest.current.enabled) {
        if (latest.current.locked)
          stop.current = followLockedPress(event, (point) => {
            if (latest.current.locked) latest.current.onLockedDrag?.(point);
          });
        return;
      }
      // A Feature card: the day under the pointer at the grab; its "lane" is the lane it was grabbed in.
      const grabDay =
        featureLane === undefined
          ? undefined
          : dayAtPoint(
              { x: event.clientX, y: event.clientY },
              latest.current.releaseStart,
              latest.current.pxPerWeek,
            );
      if (featureLane !== undefined && grabDay === undefined) return;
      const item = featureLane === undefined ? found : { ...found, lane: featureLane };
      // A press on a picked card drags every picked one that can move (033 FR-010).
      const group =
        featureLane === undefined
          ? groupOf(latest.current.picked ?? new Set<number>(), id, (other) => {
              const movable = latest.current.movable;
              return movable ? movable(other) : latest.current.itemOf(other) !== undefined;
            })
          : undefined;
      const shifting =
        featureLane === undefined
          ? undefined
          : [...(latest.current.items?.() ?? [])].filter(
              (i) => movesWithFeature(i, id) && i.lane === featureLane,
            );
      const card = event.currentTarget.getBoundingClientRect();
      const grab = { x: event.clientX - card.left, y: event.clientY - card.top };
      const press = { x: event.clientX, y: event.clientY };
      let pointer = press;
      let started = false;
      let frame: number | undefined;

      const view = (): DropView | undefined => {
        const o = latest.current;
        return dropViewAt(
          {
            item: { ...item, id },
            titleOf: (featureId) => latest.current.itemOf(featureId)?.title,
            ...(group
              ? { group: { ids: group, itemOf: (other: number) => latest.current.itemOf(other) } }
              : {}),
            ...(grabDay === undefined ? {} : { grabDay }),
            ...(shifting ? { shifting } : {}),
            sprintsOf: o.sprintsOf,
            ...(o.cadenceOf ? { cadenceOf: o.cadenceOf } : {}),
            releaseStart: o.releaseStart,
            pxPerWeek: o.pxPerWeek,
          },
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
            ...(grabDay === undefined ? {} : { feature: true as const }),
            ...(group ? { count: group.length - 1 } : {}),
            ...(drop ? { view: drop } : {}),
          },
          drop,
          group,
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
        // The plan may have locked while the card was in the hand: nothing is written.
        if (!latest.current.enabled) {
          if (latest.current.locked) latest.current.onLockedDrag?.(pointer);
          return;
        }
        if (!drop || drop.refused) return;
        if (drop.parent) latest.current.onDropOnFeature?.(group ?? [id], drop.parent.id, drop.lane);
        else if (group) latest.current.onDropSeveral?.([...group], drop.day);
        else if (grabDay === undefined) latest.current.onDrop(id, drop.lane, drop.day);
        else latest.current.onDropFeature(id, drop.lane, grabDay, drop.day);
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
