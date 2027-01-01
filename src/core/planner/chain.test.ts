import { describe, expect, it } from "vitest";
import { processModelOf, teamBacklogOf } from "../../../test/support/processFixtures";
import { CHAIN_MAX_LINKS, chainOf, hoverChain, plainLines, type ChainItem } from "./chain";
import { findMatches } from "./find";
import { buildLevels } from "./levels";
import { buildPlannerModel } from "./model";
import { releaseFixture, releaseShown, releaseTeams, releaseTree } from "./releaseFixture";

const item = (id: number, over: Partial<ChainItem> = {}): ChainItem => ({
  id,
  title: `Item ${String(id)}`,
  level: "requirement",
  open: true,
  iterationPath: "Shop\\Release 1\\Sprint 2",
  from: 14,
  to: 28,
  predecessorIds: [],
  successorIds: [],
  ...over,
});
const sprint1 = { from: 0, to: 14, iterationPath: "Shop\\Release 1\\Sprint 1" };
const sprint3 = { from: 28, to: 42, iterationPath: "Shop\\Release 1\\Sprint 3" };
const none = { from: undefined, to: undefined, iterationPath: "Shop" };
const byId = (...items: ChainItem[]) => new Map(items.map((i) => [i.id, i]));

describe.each(["basic", "agile", "scrum", "cmmi"] as const)("chain on %s (042/FR-010)", (slug) => {
  const work = releaseFixture(slug).items;
  const model = buildPlannerModel({
    process: processModelOf(slug),
    levels: buildLevels(teamBacklogOf(slug)),
    teams: releaseTeams,
    tree: releaseTree,
    release: releaseShown,
    items: work,
    scopeIds: work.map((i) => i.id),
  });
  const items = new Map<number, ChainItem>(model.items.map((i) => [i.id, i]));
  items.set(121, { ...items.get(121)!, predecessorIds: [112], successorIds: [122, 999] });
  items.set(111, { ...items.get(111)!, predecessorIds: [121] });

  it("takes the direct links from either end, and lights only what is drawn", () => {
    const chain = chainOf(items.values(), 121);
    expect([...chain].sort((a, b) => a - b)).toEqual([111, 112, 121, 122, 999]);
    const board = { lanes: model.lanes, items: new Map(model.items.map((i) => [i.id, i])) };
    const found = findMatches(
      board,
      { text: "", filters: [], focus: { id: 121, chain: true } },
      chain,
    );
    expect([...(found?.hits ?? [])].sort()).toEqual([
      "item:111",
      "item:112",
      "item:121",
      "item:122",
    ]);
  });

  it("lists them in the hover card, the undrawn as plain lines", () => {
    const chain = hoverChain({ items, id: 121 })!;
    expect(chain.lines.map((l) => l.id).sort((a, b) => a - b)).toEqual([111, 112, 121, 122, 999]);
    expect(chain.lines.find((l) => l.id === 999)?.held).toBe(false);
    expect([...plainLines(chain, model.lanes)]).toEqual([999]);
  });
});

describe("chainOf", () => {
  it("leaves out siblings and links further along, keeps a lone item and a cycle", () => {
    const items = [
      item(1, { successorIds: [2, 9] }),
      item(2, { successorIds: [3] }),
      item(3, { successorIds: [4], predecessorIds: [2] }),
      item(8, { successorIds: [3] }),
    ];
    expect([...chainOf(items, 2)].sort((a, b) => a - b)).toEqual([1, 2, 3]);
    expect([...chainOf(items, 7)]).toEqual([7]);
    expect([...chainOf([item(1, { successorIds: [1] })], 1)]).toEqual([1]);
  });
});

describe("hoverChain (042/FR-012)", () => {
  const items = byId(
    item(9, { predecessorIds: [1, 2, 3], successorIds: [4, 5] }),
    item(1, { ...sprint1, open: false }),
    item(2, none),
    item(3, sprint3),
    item(4, sprint1),
    item(5, sprint3),
  );

  it("predecessors above, successors below, each in date order, no sprint first", () => {
    const chain = hoverChain({ items, id: 9 })!;
    expect(chain.lines.map((l) => [l.dir, l.id, l.sprint, l.tone])).toEqual([
      ["up", 2, "none", "amber"],
      ["up", 1, "S1", undefined],
      ["up", 3, "S3", "red"],
      ["self", 9, "S2", undefined],
      ["down", 4, "S1", "red"],
      ["down", 5, "S3", undefined],
    ]);
    expect(chain.lines[3]).toMatchObject({ title: "Item 9", sprintName: "Sprint 2" });
    expect(chain.notes).toEqual(["2 links are in the wrong order (the sprints in red)."]);
    expect(chain.more).toBeUndefined();
  });

  it("one line says which link is in the wrong order", () => {
    const up = byId(item(9, { predecessorIds: [3] }), item(3, sprint3));
    expect(hoverChain({ items: up, id: 9 })!.notes).toEqual([
      "#3 is planned in S3, after this item (S2), which waits for it.",
    ]);
    const down = byId(item(9, { successorIds: [4] }), item(4, sprint1));
    expect(hoverChain({ items: down, id: 9 })!.notes).toEqual([
      "#4 is planned in S1, before this item (S2), which it waits for.",
    ]);
  });

  it("is not red for a finished predecessor, a finished bug that waits or a release iteration", () => {
    const quiet = byId(
      item(9, { level: "bug", open: false, predecessorIds: [3] }),
      item(3, sprint3),
    );
    expect(hoverChain({ items: quiet, id: 9 })!.lines[0]?.tone).toBeUndefined();
    const whole = byId(
      item(9, { predecessorIds: [3, 4] }),
      item(3, { ...sprint3, open: false }),
      item(4, { ...sprint3, wholeRelease: true }),
    );
    expect(hoverChain({ items: whole, id: 9 })!.notes).toEqual([]);
  });

  it("takes the page's names and looks, and is undefined without links", () => {
    const chain = hoverChain({
      items,
      id: 9,
      sprintName: () => "Iteration 7",
      look: (i) => ({ title: `${i.title}!` }),
    })!;
    expect(chain.lines[1]).toMatchObject({
      title: "Item 1!",
      sprint: "I7",
      sprintName: "Iteration 7",
    });
    expect(hoverChain({ items: byId(item(9)), id: 9 })).toBeUndefined();
    expect(hoverChain({ items, id: 77 })).toBeUndefined();
  });

  it("caps the links, keeping the ones in the wrong order", () => {
    const many = Array.from({ length: 12 }, (_, i) => 100 + i);
    const wide = byId(
      item(9, { successorIds: many }),
      ...many.map((id) => item(id, id === 111 ? { from: 42, to: 56 } : sprint3)),
    );
    wide.set(111, item(111, sprint1));
    wide.set(110, item(110, { from: 42, to: 56 }));
    const chain = hoverChain({ items: wide, id: 9 })!;
    const links = chain.lines.filter((l) => l.dir !== "self");
    expect(links).toHaveLength(CHAIN_MAX_LINKS);
    expect(links.some((l) => l.id === 111 && l.tone === "red")).toBe(true);
    expect(chain.more).toBe("+4 more · click the card to see its whole chain");
  });
});
