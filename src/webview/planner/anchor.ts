// Keeping a card still on screen while what opens or closes above it moves it (old Rules PLANNER-159, 160). Pure.
import type { TeamsLayout } from "../../core/planner/layout.ts";

/**
 * A card to keep in place: its token and where it was before the change. A token is `item:12`, `card:3` or `group:4`
 * (the first box of that work item), or `cardBox:<key>` and `groupBox:<key>` (one box of the layout, in one lane).
 */
export interface ScrollAnchor {
  token: string;
  y: number;
}

/** The top of a card in a layout by its token; undefined when it is not drawn. */
export function tokenY(layout: TeamsLayout, token: string): number | undefined {
  const at = token.indexOf(":");
  const kind = token.slice(0, at);
  const raw = token.slice(at + 1);
  const id = Number(raw);
  if (kind === "item") return layout.itemRects.get(id)?.y;
  if (kind === "card") return layout.boxOfCard.get(id)?.y;
  if (kind === "group") return layout.groups.find((box) => box.group.id === id)?.y;
  if (kind === "cardBox") return layout.cards.find((box) => box.key === raw)?.y;
  if (kind === "groupBox") return layout.groups.find((box) => box.key === raw)?.y;
  return undefined;
}

/** How far to scroll so the anchored card stays where it was on screen: 0 when it did not move or is gone. */
export function anchorShift(anchor: ScrollAnchor, layout: TeamsLayout): number {
  const y = tokenY(layout, anchor.token);
  return y === undefined ? 0 : y - anchor.y;
}

/** The first of `anchors` still drawn in `layout`, and how far to scroll to keep it still; 0 when none is. */
export function chainShift(anchors: readonly ScrollAnchor[], layout: TeamsLayout): number {
  for (const anchor of anchors) {
    const y = tokenY(layout, anchor.token);
    if (y !== undefined) return y - anchor.y;
  }
  return 0;
}

/** The part of the board on screen, in the layout's pixels (x from the left of the canvas, y under the axis). */
export interface ViewBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * The card the reader is most likely looking at, for a change that resizes the whole board (fold or unfold every
 * group, the density): the box on screen nearest the middle of the view, an item before a card before a group when
 * they are as near. It comes with what holds it (its card, then its group), so the chain still has a box once a fold
 * hides it. Empty when nothing is on screen.
 */
export function anchorsInView(layout: TeamsLayout, view: ViewBox): ScrollAnchor[] {
  const middle = (view.top + view.bottom) / 2;
  const seen = (b: { x: number; y: number; w: number; h: number }): boolean =>
    b.x < view.right && b.x + b.w > view.left && b.y < view.bottom && b.y + b.h > view.top;
  const far = (b: { y: number; h: number }): number =>
    Math.abs(Math.min(Math.max(middle, b.y), b.y + b.h) - middle);
  let best: { far: number; chain: ScrollAnchor[] } | undefined;
  const offer = (d: number, chain: () => ScrollAnchor[]): void => {
    if (!best || d < best.far) best = { far: d, chain: chain() };
  };
  const groupOf = (cardKey: string): ScrollAnchor[] => {
    const card = layout.cards.find((box) => box.key === cardKey);
    if (!card) return [];
    const group = layout.groups.find(
      (box) => box.group.id === card.group.id && box.lane === card.lane,
    );
    return [
      { token: `cardBox:${card.key}`, y: card.y },
      ...(group ? [{ token: `groupBox:${group.key}`, y: group.y }] : []),
    ];
  };
  for (const box of layout.items)
    if (seen(box))
      offer(far(box), () => [
        { token: `item:${String(box.item.id)}`, y: box.y },
        ...groupOf(box.cardKey),
      ]);
  for (const box of layout.cards) if (seen(box)) offer(far(box), () => groupOf(box.key));
  for (const box of layout.groups)
    if (seen(box)) offer(far(box), () => [{ token: `groupBox:${box.key}`, y: box.y }]);
  return best?.chain ?? [];
}
