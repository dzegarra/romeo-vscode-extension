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
import { plannerItem, type Board } from "./board.ts";
import type { Picked } from "./useSuggestions.ts";

const NO_PINS: Pin[] = [];
/** The room left of a card scrolled to, and above it (px). */
const LEAD_X = 16;
const LEAD_Y = 120;

const editedIds = (edit: SuggestionEdit): number[] => ("ids" in edit ? edit.ids : [edit.id]);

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
  const moved = edit.type === "move" ? edit.id : undefined;
  const from = moved === undefined ? undefined : before.board.layout.itemRects.get(moved);
  const to = moved === undefined ? undefined : board.layout.itemRects.get(moved);
  const model = moved === undefined ? undefined : before.board.items.get(moved);
  const travels = !!from && !!to && (from.x !== to.x || from.y !== to.y);
  let removed: PreviewOverlay["removed"] = [];
  if (moved !== undefined) {
    const items = before.plan.items.map(plannerItem);
    const left = buildLinks(after.plan.items.map(plannerItem)).arrows;
    const gone = buildLinks(items).arrows.filter(
      (a) =>
        (a.from === moved || a.to === moved) &&
        !left.some((b) => a.from === b.from && a.to === b.to && a.kind === b.kind),
    );
    if (gone.length) {
      const scene = arrowScene(board, after.plan, pxPerWeek);
      const old = arrowScene(before.board, before.plan, pxPerWeek);
      removed = buildArrows(
        { items, arrows: gone, featureArrows: [], related: [] },
        { ...scene, card: (id) => (id === moved ? old.card(id) : scene.card(id)) },
        { arrows: true, related: false, bugs: true },
      ).arrows;
    }
  }
  const extension =
    moved === undefined ? undefined : extensionOf(before.board.layout, board.layout, moved);
  return {
    frames,
    ...(travels && model ? { ghost: { model, rect: from } } : {}),
    ...(travels ? { move: { from, to } } : {}),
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
  boardOf,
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
  /** The board of a plan, with the folds and the zoom on screen. */
  boardOf: (plan: PlanSnapshot) => Board | undefined;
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
    const old = previewing && realPlan ? boardOf(realPlan) : undefined;
    return old && realPlan ? { board: old, plan: realPlan } : undefined;
  }, [previewing, realPlan, boardOf]);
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
    const rect = ids
      .flatMap((id) => board.layout.itemRects.get(id) ?? board.layout.boxOfCard.get(id) ?? [])
      .at(0);
    if (answered) target.current = undefined;
    if (!rect) return;
    const view = {
      scrollLeft: element.scrollLeft,
      scrollTop: element.scrollTop,
      width: element.clientWidth,
      height: element.clientHeight,
      axis,
    };
    if (boxInView(rect, view)) return;
    // A narrow board keeps as much of the card as it can: the lead shrinks to what is spare.
    const spare = element.clientWidth - LABEL_W - rect.w;
    element.scrollTo({
      left: Math.max(0, rect.x - LABEL_W - Math.max(0, Math.min(LEAD_X, spare / 2))),
      top: Math.max(0, rect.y - LEAD_Y),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, [board, selected?.seq, answered, area, axis]);

  return { pins, overlay, reveal };
}
