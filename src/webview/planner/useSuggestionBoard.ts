// The Suggestions on the Release planner's board (043/FR-012, FR-013): where the pins go, the previewed option drawn
// over the plan as it would be, and the scroll to the card of the option picked.
import { useCallback, useEffect, useMemo, useRef, type RefObject } from "react";
import { buildArrows } from "../../core/planner/arrows.ts";
import { LABEL_W, boxInView } from "../../core/planner/geometry.ts";
import type { CardBox, Rect, TeamsLayout } from "../../core/planner/layout.ts";
import { buildLinks } from "../../core/planner/links.ts";
import { placePins, type Pin, type PinSpot } from "../../core/planner/suggestions/pins.ts";
import type { Suggestion, SuggestionEdit } from "../../core/planner/suggestions/types.ts";
import { boardWidth } from "../components/PlannerBoard/PlannerBoard.tsx";
import type { PreviewOverlay } from "../components/PreviewLayer/PreviewLayer.tsx";
import type { PlanSnapshot } from "../plannerProtocol.ts";
import { arrowScene } from "./arrowScene.ts";
import { layoutBoard, plannerItem, type Board, type BoardModel, type BoardView } from "./board.ts";
import type { Picked } from "./useSuggestions.ts";

const NO_PINS: Pin[] = [];
/** The room left of a card scrolled to, and above it (px). */
const LEAD_X = 16;
/** The least room left of it: the frame of a preview and its glow (px). */
const MIN_LEAD_X = 8;
const LEAD_Y = 120;

/** The items an option writes. */
export const editedIds = (edit: SuggestionEdit): number[] => ("ids" in edit ? edit.ids : [edit.id]);

/** Where an item is drawn, for its pin: its card, or what holds it while it is closed. */
function spotsOf(board: Board, plan: PlanSnapshot, pxPerWeek: number) {
  const scene = arrowScene(board, plan, pxPerWeek);
  return (id: number): PinSpot | undefined => {
    const { layout } = board;
    const end = scene.card(id);
    if (end) {
      // A folded Epic holds everything inside it: its pin sits at the end of its line, clear of the name.
      const epic =
        !end.real && end.flash?.startsWith("epic:")
          ? layout.groupOfCard.get(board.byId.get(id)?.parentId ?? id)
          : undefined;
      const { x, y, w } = epic ?? end.rect;
      const holder = end.real ? `item:${String(id)}` : `${end.flash ?? ""}|${end.lane ?? ""}`;
      return { x, y, w, real: end.real, holder };
    }
    const card = layout.boxOfCard.get(id);
    if (card) return { x: card.x, y: card.y, w: card.w, real: true, holder: `feat:${String(id)}` };
    const group = layout.groupOfCard.get(id);
    return group
      ? { x: group.x, y: group.y, w: group.w, real: false, holder: `epic|${group.key}` }
      : undefined;
  };
}

/** The part a card's box grows by when the option stretches its dates. */
function extensionOf(before: TeamsLayout, after: TeamsLayout, id: number): Rect | undefined {
  const boxOf = (layout: TeamsLayout): CardBox | undefined => {
    const key = layout.items.find((box) => box.item.id === id)?.cardKey;
    return layout.cards.find((box) => box.key === key);
  };
  const now = boxOf(after);
  const old = before.cards.find((box) => box.key === now?.key);
  if (!now || !old) return undefined;
  const { y, h } = now;
  if (now.x + now.w > old.x + old.w) {
    const x = old.x + old.w;
    return { x, y, w: now.x + now.w - x, h };
  }
  return now.x < old.x ? { x: now.x, y, w: old.x - now.x, h } : undefined;
}

/** The smallest rectangle holding both. */
function around(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

/** What the option adds over `after`, the board of the plan as it would be; `before` is the plan as it is. */
export function previewOverlay(
  edit: SuggestionEdit,
  before: { board: Board; plan: PlanSnapshot },
  after: { board: Board; plan: PlanSnapshot },
  pxPerWeek: number,
): PreviewOverlay {
  const { board } = after;
  const ids = editedIds(edit);
  const frames = ids.flatMap((id) => board.layout.itemRects.get(id) ?? []);
  // Who travels: every item whose place was kept for it, and that is drawn in the plan as it is.
  const ghosts = ids.flatMap((id) => {
    const rect = board.layout.held.get(id);
    const model = before.board.items.get(id);
    return rect && model ? [{ model, rect }] : [];
  });
  const moves = ids.flatMap((id) => {
    const from = board.layout.held.get(id);
    const to = board.layout.itemRects.get(id);
    return from && to ? [{ from, to }] : [];
  });
  let removed: PreviewOverlay["removed"] = [];
  if (edit.type !== "assign") {
    const edited = new Set(ids);
    const items = before.plan.items.map(plannerItem);
    const left = buildLinks(after.plan.items.map(plannerItem)).arrows;
    const gone = buildLinks(items).arrows.filter(
      (a) =>
        (edited.has(a.from) || edited.has(a.to)) &&
        !left.some((b) => a.from === b.from && a.to === b.to && a.kind === b.kind),
    );
    if (gone.length) {
      const scene = arrowScene(board, after.plan, pxPerWeek);
      const old = arrowScene(before.board, before.plan, pxPerWeek);
      // An end that moves is where its faded card is.
      const card = (id: number) => {
        if (!edited.has(id)) return scene.card(id);
        const end = old.card(id);
        const rect = board.layout.held.get(id);
        return end && rect ? { ...end, rect, lane: rect.lane } : end;
      };
      removed = buildArrows(
        { items, arrows: gone, featureArrows: [], related: [] },
        { ...scene, card },
        { arrows: true, related: false, bugs: true },
      ).arrows;
    }
  }
  // The box that grows is that of the first item moved.
  const moved = edit.type === "assign" || edit.type === "teamValue" ? undefined : ids[0];
  const extension =
    moved === undefined ? undefined : extensionOf(before.board.layout, board.layout, moved);
  return {
    frames,
    ghosts,
    moves,
    removed,
    ...(extension ? { extension } : {}),
    width: boardWidth(board.start, board.end, pxPerWeek),
    height: board.layout.height,
  };
}

export function useSuggestionBoard({
  open,
  items,
  selected,
  edit,
  answered,
  previewing,
  board,
  plan,
  realPlan,
  realModel,
  view: boardView,
  pxPerWeek,
  area,
  axis,
}: {
  open: boolean;
  items: readonly Suggestion[];
  selected: Picked | undefined;
  /** What the picked option writes. */
  edit: SuggestionEdit | undefined;
  /** The host answered for the picked option; `previewing`: with writes to show on the board. */
  answered: boolean;
  previewing: boolean;
  /** The board on screen and its plan: the previewed one while there is a preview. */
  board: Board | undefined;
  plan: PlanSnapshot | undefined;
  realPlan: PlanSnapshot | undefined;
  /** The model of the plan as it is, while there is a preview. */
  realModel: BoardModel | undefined;
  /** The folds and the zoom on screen. */
  view: BoardView;
  pxPerWeek: number;
  area: RefObject<HTMLDivElement | null>;
  /** The height of the sticky axis. */
  axis: number;
}): {
  pins: Pin[];
  overlay: PreviewOverlay | undefined;
  /** Scrolls to the first of these that is drawn, once the host has answered and the board is laid out. */
  reveal: (ids: readonly number[]) => void;
} {
  const pins = useMemo(
    () =>
      open && board && plan
        ? placePins(items, selected?.key, spotsOf(board, plan, pxPerWeek))
        : NO_PINS,
    [open, items, selected?.key, board, plan, pxPerWeek],
  );

  const before = useMemo(() => {
    return previewing && realPlan && realModel
      ? { board: layoutBoard(realModel, boardView), plan: realPlan }
      : undefined;
  }, [previewing, realPlan, realModel, boardView]);
  const overlay = useMemo(
    () =>
      edit && before && board && plan
        ? previewOverlay(edit, before, { board, plan }, pxPerWeek)
        : undefined,
    [edit, before, board, plan, pxPerWeek],
  );

  const target = useRef<readonly number[] | undefined>(undefined);
  const reveal = useCallback((ids: readonly number[]): void => {
    target.current = ids;
  }, []);
  useEffect(() => {
    const ids = target.current;
    const element = area.current;
    if (!ids || !element || !board) return;
    const first = ids
      .flatMap((id) => {
        const { itemRects, held, boxOfCard } = board.layout;
        const to = itemRects.get(id) ?? held.get(id) ?? boxOfCard.get(id);
        return to ? [{ to, from: held.get(id) ?? to }] : [];
      })
      .at(0);
    if (answered) target.current = undefined;
    if (!first) return;
    // Both places of a card that moves are brought into view when the board is wide enough, else the new one.
    const both = around(first.from, first.to);
    const rect = both.w <= element.clientWidth - LABEL_W ? both : first.to;
    const view = {
      scrollLeft: element.scrollLeft,
      scrollTop: element.scrollTop,
      width: element.clientWidth,
      height: element.clientHeight,
      axis,
    };
    if (boxInView(rect, view)) return;
    // A narrow board keeps as much of the card as it can: the lead shrinks to what is spare, down to the frame's room.
    const spare = element.clientWidth - LABEL_W - rect.w;
    element.scrollTo({
      left: Math.max(0, rect.x - LABEL_W - Math.max(MIN_LEAD_X, Math.min(LEAD_X, spare / 2))),
      top: Math.max(0, rect.y - LEAD_Y),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, [board, selected?.seq, answered, area, axis]);

  return { pins, overlay, reveal };
}
