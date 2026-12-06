// The arrows of the board (032 T030): the scene the pure arrow builder takes (`core/planner/arrows.ts`), made from the
// layout's boxes. Each end names its card, or the closed Feature or folded Epic that holds the item at its sprint; the
// rails run at the sprint boundaries of the end's own lane (each lane has its cadence). Pure.
import {
  buildArrows,
  type ArrowScene,
  type DrawnArrow,
  type DrawnRelated,
  type Endpoint,
} from "../../core/planner/arrows.ts";
import { boardX, spanBox } from "../../core/planner/geometry.ts";
import { SIZES, type CardBox, type GroupBox, type Rect } from "../../core/planner/layout.ts";
import { buildLinks } from "../../core/planner/links.ts";
import type { PlanSnapshot } from "../plannerProtocol.ts";
import { plannerItem, type Board } from "./board.ts";

/** "Sprint 42" is "S42"; a name without a number stays as it is. */
export const sprintTagOf = (name: string): string => {
  const number = /(\d+)\s*$/.exec(name)?.[1];
  return number ? `S${number}` : name;
};

/** The x of the sprint boundaries (sorted) of one lane's cadence. */
function boundariesOf(
  plan: PlanSnapshot,
  team: string,
  start: number,
  pxPerWeek: number,
): number[] {
  const cadence = plan.cadences.find((c) => c.teams.includes(team));
  const xs = (cadence?.sprints ?? []).flatMap((s) => [
    boardX(s.start, start, pxPerWeek),
    boardX(s.end + 1, start, pxPerWeek),
  ]);
  return [...new Set(xs)].sort((a, b) => a - b);
}

/** The scene of a board: where each end of an arrow lies. */
export function arrowScene(board: Board, plan: PlanSnapshot, pxPerWeek: number): ArrowScene {
  const { layout } = board;
  const lanes = new Map<string, number[]>();
  const lane = (team: string): number[] => {
    const known = lanes.get(team) ?? boundariesOf(plan, team, board.start, pxPerWeek);
    lanes.set(team, known);
    return known;
  };
  const cardBoxes = new Map<string, CardBox>(layout.cards.map((box) => [box.key, box]));
  const groupBoxes = new Map<string, GroupBox>();
  for (const box of layout.groups)
    for (const card of box.group.cards) groupBoxes.set(`${String(card.id)}|${box.lane}`, box);
  const sprintOf = (id: number): { name: string; lane: string } | undefined => {
    const item = board.byId.get(id);
    if (!item?.lane || !item.span) return undefined;
    const sprint = plan.cadences
      .find((c) => c.teams.includes(item.lane as string))
      ?.sprints.find((s) => (item.span?.[0] ?? 0) >= s.start && (item.span?.[0] ?? 0) <= s.end);
    return sprint ? { name: sprint.name, lane: item.lane } : undefined;
  };
  /** The part of a box over the days of the item's sprint. */
  const slot = (box: Rect, id: number, level: "feature" | "epic"): Rect => {
    const span = board.byId.get(id)?.span;
    if (!span) return box;
    const own = spanBox(span[0], span[1] + 1, board.start, pxPerWeek, level);
    const x = Math.max(box.x, Math.min(own.x, box.x + box.w - 8));
    return { x, y: box.y, w: Math.max(8, Math.min(own.w, box.x + box.w - x)), h: box.h };
  };
  const epicToken = (cardId: number | undefined): string[] => {
    const group = cardId === undefined ? undefined : layout.groupOfCard.get(cardId)?.group.id;
    return group ? [`epic:${String(group)}`] : [];
  };
  return {
    pxPerWeek,
    boundaries: [...new Set(plan.cadences.flatMap((c) => c.teams).flatMap(lane))].sort(
      (a, b) => a - b,
    ),
    rowPitch: SIZES.item + SIZES.rowGap,
    entry: "auto",
    sprintTag: (id) => {
      const sprint = sprintOf(id);
      return sprint ? sprintTagOf(sprint.name) : undefined;
    },
    card: (id): Endpoint | undefined => {
      const item = board.byId.get(id);
      const own = layout.itemRects.get(id);
      const cardId = item?.parentId ?? own?.cardId;
      const tokens = [
        `item:${String(id)}`,
        ...(cardId === undefined ? [] : [`feat:${String(cardId)}`]),
        ...epicToken(cardId),
      ];
      if (own) {
        return {
          rect: own,
          lane: own.lane,
          tokens,
          real: true,
          boundaries: lane(own.lane),
          flash: `item:${String(id)}`,
        };
      }
      if (!item?.lane || cardId === undefined) return undefined;
      const sprint = sprintOf(id);
      const tag = `#${String(id)}${sprint ? ` · ${sprintTagOf(sprint.name)}` : ""}`;
      const key = `${String(cardId)}|${item.lane}`;
      const card = cardBoxes.get(key);
      if (card)
        return {
          rect: slot(card, id, "feature"),
          lane: card.lane,
          tokens,
          real: false,
          boundaries: lane(card.lane),
          tag,
          flash: `feat:${String(cardId)}`,
        };
      const group = groupBoxes.get(key);
      return group
        ? {
            rect: slot(group, id, "epic"),
            lane: group.lane,
            tokens,
            real: false,
            boundaries: lane(group.lane),
            tag,
            flash: `epic:${String(group.group.id)}`,
          }
        : undefined;
    },
    feature: (id): Endpoint | undefined => {
      const tokens = [`feat:${String(id)}`, ...epicToken(id)];
      const card = layout.boxOfCard.get(id);
      if (card)
        return card.open
          ? undefined
          : {
              rect: card,
              lane: card.lane,
              tokens,
              real: false,
              boundaries: lane(card.lane),
              flash: `feat:${String(id)}`,
            };
      const group = layout.groupOfCard.get(id);
      return group
        ? {
            rect: group,
            lane: group.lane,
            tokens: [`epic:${String(group.group.id)}`, ...tokens],
            real: false,
            boundaries: lane(group.lane),
            flash: `epic:${String(group.group.id)}`,
          }
        : undefined;
    },
  };
}

/** The arrows and the Related lines of a board, in the pixels of its layout. */
export function boardArrows(
  board: Board,
  plan: PlanSnapshot,
  pxPerWeek: number,
  /** The "Generic links" option: the dotted Related lines are drawn only when on (034). */
  genericLinks = false,
): { arrows: DrawnArrow[]; related: DrawnRelated[] } {
  const items = plan.items.map(plannerItem);
  const links = buildLinks(items);
  return buildArrows(
    { items, arrows: links.arrows, featureArrows: links.featureArrows, related: links.related },
    arrowScene(board, plan, pxPerWeek),
    { arrows: true, related: genericLinks, bugs: true },
    board.layout.itemRects,
  );
}
