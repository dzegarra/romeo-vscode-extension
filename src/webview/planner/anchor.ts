// Keeping a card still on screen while what opens or closes above it moves it (old Rules PLANNER-159, 160). Pure.
import type { TeamsLayout } from "../../core/planner/layout.ts";

/** A card to keep in place: its token (`item:12`, `card:3`, `group:4`) and where it was before the change. */
export interface ScrollAnchor {
  token: string;
  y: number;
}

/** The top of a card in a layout by its token; undefined when it is not drawn. */
export function tokenY(layout: TeamsLayout, token: string): number | undefined {
  const [kind, raw] = token.split(":");
  const id = Number(raw);
  if (kind === "item") return layout.itemRects.get(id)?.y;
  if (kind === "card") return layout.boxOfCard.get(id)?.y;
  if (kind === "group") return layout.groups.find((box) => box.group.id === id)?.y;
  return undefined;
}

/** How far to scroll so the anchored card stays where it was on screen: 0 when it did not move or is gone. */
export function anchorShift(anchor: ScrollAnchor, layout: TeamsLayout): number {
  const y = tokenY(layout, anchor.token);
  return y === undefined ? 0 : y - anchor.y;
}
