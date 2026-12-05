import { describe, expect, it } from "vitest";
import { LABEL_W } from "./geometry";
import {
  countCards,
  hasWork,
  layoutTeams,
  SIZES,
  UNPLANNED_DAYS,
  type LayoutCard,
  type LayoutGroup,
  type LayoutLane,
  type TeamsLayoutInput,
} from "./layout";

const START = 1000;
const END = START + 84;
const sprint = (n: number) => ({ from: START + 14 * n, to: START + 14 * (n + 1) });
const item = (id: number, n?: number, extra = {}) => ({
  id,
  open: true,
  ...(n === undefined ? {} : sprint(n)),
  ...extra,
});
const card = (
  id: number,
  items: LayoutCard["items"],
  range?: [number, number],
  done = false,
): LayoutCard => ({
  id,
  done,
  items,
  ...(range ? { from: sprint(range[0]).from, to: sprint(range[1]).to } : {}),
});
const group = (id: number, cards: LayoutCard[], range?: [number, number]): LayoutGroup => ({
  id,
  cards,
  ...(range ? { from: sprint(range[0]).from, to: sprint(range[1]).to } : {}),
});
const lane = (groups: LayoutGroup[]): LayoutLane => ({ team: "A", groups, running: [] });
const input = (lanes: LayoutLane[], extra: Partial<TeamsLayoutInput> = {}): TeamsLayoutInput => ({
  lanes,
  releaseStart: START,
  releaseEnd: END,
  pxPerWeek: 80,
  open: new Set(),
  unfolded: new Set(),
  groupsOpen: new Set(),
  foldedLanes: new Set(),
  density: "compact",
  show: { done: true, doneFeatures: true, emptyFeatures: false, bugs: true },
  ...extra,
});

describe("layoutTeams by days", () => {
  it("a folded group is one card over its days, at least the lane minimum tall", () => {
    const layout = layoutTeams(
      input([lane([group(1, [card(10, [item(100, 0)], [0, 1])], [0, 1])])]),
    );
    const [box] = layout.groups;
    expect(box?.x).toBe(LABEL_W + 2);
    expect(box?.w).toBe(4 * 80 - 4);
    expect(layout.cards).toHaveLength(0);
    expect(layout.lanes[0]?.h).toBe(SIZES.laneMin);
  });

  it("an unfolded group packs its cards in rows: overlapping cards stack, the others share a row", () => {
    const g = group(
      1,
      [
        card(10, [item(100, 0)], [0, 1]),
        card(11, [item(101, 1)], [1, 1]),
        card(12, [item(102, 2)], [2, 2]),
      ],
      [0, 2],
    );
    const layout = layoutTeams(input([lane([g])], { groupsOpen: new Set([1]) }));
    const ys = Object.fromEntries(layout.cards.map((c) => [c.card.id, c.y]));
    expect(ys[11]).toBeGreaterThan(ys[10] ?? 0);
    expect(ys[12]).toBe(ys[10]);
    expect(layout.groupRegions).toHaveLength(1);
    expect(layout.groupOfCard.get(11)?.group.id).toBe(1);
  });

  it("an open card holds its items at their sprint's days; the same sprint stacks them", () => {
    const c = card(10, [item(100, 0), item(101, 0), item(102, 1)], [0, 1]);
    const layout = layoutTeams(
      input([lane([group(1, [c], [0, 1])])], { groupsOpen: new Set([1]), open: new Set([10]) }),
    );
    const at = (id: number) => layout.itemRects.get(id);
    expect(at(100)?.y).toBe(at(102)?.y);
    expect((at(101)?.y ?? 0) - (at(100)?.y ?? 0)).toBe(SIZES.item + SIZES.rowGap);
    expect(at(102)?.x).toBe(LABEL_W + 14 * (80 / 7) + 10);
    expect(at(100)?.w).toBe(160 - 20);
    expect(layout.regions[0]?.shown).toBe(3);
    expect(layout.noSprint).toHaveLength(0);
  });

  it("items with no sprint go to the No sprint line, with a chip each", () => {
    const c = card(10, [item(100), item(101)], [0, 1]);
    const layout = layoutTeams(
      input([lane([group(1, [c], [0, 1])])], { groupsOpen: new Set([1]), open: new Set([10]) }),
    );
    expect(layout.noSprint[0]?.items.map((i) => i.id)).toEqual([100, 101]);
    expect(layout.itemRects.get(100)?.h).toBe(SIZES.noSprint);
    expect(layout.itemRects.get(100)?.cardId).toBe(10);
  });

  it("a card not planned is drawn over its group's span, at least three weeks, after the planned ones", () => {
    const g = group(1, [card(10, [item(100, 0)], [0, 0]), card(11, [item(101)])], [0, 0]);
    const layout = layoutTeams(input([lane([g])], { groupsOpen: new Set([1]) }));
    const unplanned = layout.cards.find((c) => c.card.id === 11);
    expect(unplanned?.unplanned).toBe(true);
    expect(unplanned?.to).toBe(START + UNPLANNED_DAYS);
    expect(unplanned?.y).toBeGreaterThan(layout.cards.find((c) => c.card.id === 10)?.y ?? 0);
  });

  it("nothing is placed outside the release", () => {
    const c = card(10, [item(100, 0)]);
    const wide = { ...c, from: START - 30, to: END + 30 };
    const layout = layoutTeams(
      input([lane([group(1, [wide], [0, 0])])], { groupsOpen: new Set([1]) }),
    );
    expect(layout.cards[0]?.from).toBe(START);
    expect(layout.cards[0]?.to).toBe(END);
  });

  it("hides done cards behind a foot link that unfolds them", () => {
    const g = group(
      1,
      [card(10, [item(100, 0)], [0, 0]), card(11, [item(101, 0, { open: false })], [0, 0], true)],
      [0, 0],
    );
    const lanes = [lane([g])];
    const off = { done: true, doneFeatures: false, emptyFeatures: false, bugs: true };
    const folded = layoutTeams(input(lanes, { groupsOpen: new Set([1]), show: off }));
    expect(folded.foot[0]?.links[0]).toMatchObject({ count: 1, unfolded: false, key: "done|A" });
    expect(folded.cards.map((c) => c.card.id)).toEqual([10]);
    const shown = layoutTeams(
      input(lanes, { groupsOpen: new Set([1]), show: off, unfolded: new Set(["done|A"]) }),
    );
    expect(shown.cards.map((c) => c.card.id)).toEqual([10, 11]);
    expect(countCards(shown)).toBe(2);
  });

  it("hides a card with no items unless asked, and a Bug-only card needs the Bugs option", () => {
    const show = { done: true, doneFeatures: true, emptyFeatures: false, bugs: false };
    expect(hasWork(card(1, []), show)).toBe(false);
    expect(hasWork(card(1, []), { ...show, emptyFeatures: true })).toBe(true);
    expect(hasWork(card(1, [item(5, 0, { bug: true })]), show)).toBe(false);
    expect(hasWork(card(1, [item(5, 0, { bug: true })]), { ...show, bugs: true })).toBe(true);
  });

  it("a folded lane is one line with a pill per span; positions follow the zoom", () => {
    const l: LayoutLane = { team: "A", groups: [], running: [{ ...sprint(0), count: 3 }] };
    const at80 = layoutTeams(input([l], { foldedLanes: new Set(["A"]) }));
    const at160 = layoutTeams(input([l], { foldedLanes: new Set(["A"]), pxPerWeek: 160 }));
    expect(at80.lanes[0]).toMatchObject({ folded: true, h: SIZES.laneFolded });
    expect(at160.pills[0]?.w).toBe(2 * (at80.pills[0]?.w ?? 0) + 20);
  });
});
