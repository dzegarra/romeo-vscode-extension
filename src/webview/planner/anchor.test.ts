import { describe, expect, it } from "vitest";
import {
  layoutTeams,
  type LayoutCard,
  type LayoutGroup,
  type TeamsLayoutInput,
} from "../../core/planner/layout.ts";
import { anchorsInView, chainShift, tokenY } from "./anchor.ts";

// Keeping the card the reader looks at still across a fold of every group or a change of density.

const START = 1000;
const sprint = (n: number) => ({ from: START + 14 * n, to: START + 14 * (n + 1) });
const card = (id: number, items: number[]): LayoutCard => ({
  id,
  done: false,
  items: items.map((i) => ({ id: i, open: true, ...sprint(0) })),
  ...sprint(0),
});
const group = (id: number, cards: LayoutCard[]): LayoutGroup => ({
  id,
  cards,
  from: sprint(0).from,
  to: sprint(1).to,
});
const lanes = [
  {
    team: "A",
    running: [],
    groups: [group(1, [card(10, [100, 101])]), group(2, [card(20, [200, 201])])],
  },
];
const input = (extra: Partial<TeamsLayoutInput> = {}): TeamsLayoutInput => ({
  lanes,
  releaseStart: START,
  releaseEnd: START + 84,
  pxPerWeek: 80,
  open: new Set([10, 20]),
  unfolded: new Set(),
  groupsOpen: new Set([1, 2]),
  foldedLanes: new Set(),
  density: "compact",
  show: { done: true, doneFeatures: true, emptyFeatures: false, bugs: true },
  ...extra,
});
const everything = { left: 0, right: 10_000 };

describe("anchorsInView", () => {
  it("picks the box nearest the middle of the view, with its card and group after it", () => {
    const layout = layoutTeams(input());
    const item = layout.items.find((b) => b.item.id === 200);
    expect(item).toBeDefined();
    const middle = (item?.y ?? 0) + 1;
    const chain = anchorsInView(layout, { ...everything, top: middle - 50, bottom: middle + 50 });
    expect(chain.map((a) => a.token)).toEqual(["item:200", "cardBox:20|A", "groupBox:2|A"]);
  });

  it("is empty when nothing is on screen", () => {
    const layout = layoutTeams(input());
    expect(anchorsInView(layout, { left: 0, right: 10, top: 0, bottom: 10 })).toEqual([]);
  });
});

describe("chainShift", () => {
  it("falls back on the group once folding every group hides the item", () => {
    const open = layoutTeams(input());
    const item = open.items.find((b) => b.item.id === 200);
    const middle = (item?.y ?? 0) + 1;
    const chain = anchorsInView(open, { ...everything, top: middle - 50, bottom: middle + 50 });
    const folded = layoutTeams(input({ groupsOpen: new Set() }));
    expect(tokenY(folded, "item:200")).toBeUndefined();
    const groupBefore = tokenY(open, "groupBox:2|A") ?? 0;
    const groupAfter = tokenY(folded, "groupBox:2|A") ?? 0;
    expect(groupAfter).toBeLessThan(groupBefore);
    expect(chainShift(chain, folded)).toBe(groupAfter - groupBefore);
  });

  it("keeps the item itself across a change of density", () => {
    const compact = layoutTeams(input());
    const item = compact.items.find((b) => b.item.id === 201);
    const middle = (item?.y ?? 0) + 1;
    const chain = anchorsInView(compact, { ...everything, top: middle - 5, bottom: middle + 5 });
    expect(chain[0]?.token).toBe("item:201");
    const comfortable = layoutTeams(input({ density: "comfortable" }));
    expect(chainShift(chain, comfortable)).toBe(
      (tokenY(comfortable, "item:201") ?? 0) - (item?.y ?? 0),
    );
    expect(chainShift(chain, comfortable)).not.toBe(0);
  });
});
