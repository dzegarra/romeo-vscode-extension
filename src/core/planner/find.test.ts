import { describe, expect, it } from "vitest";
import type { FindBadge, FindState } from "../find/query";
import { parseDay } from "./dates";
import { badgeCounts, findMatches, findTargets, keepParents, mergeFolds } from "./find";
import type { FindBoard } from "./find";
import { layoutTeams } from "./layout";
import { buildPlannerModel, toLayoutLanes, type PlannerModel } from "./model";
import { plannerFixture } from "./plannerFixture";
import { releaseFixture, releaseShown, releaseTeams, releaseTree } from "./releaseFixture";
import { buildLevels } from "./levels";
import { processModelOf, teamBacklogOf } from "../../../test/support/processFixtures";

const PROCESSES = ["basic", "agile", "scrum", "cmmi"] as const;

const boardOf = (model: PlannerModel): FindBoard => ({
  lanes: model.lanes,
  items: new Map(model.items.map((i) => [i.id, i])),
});
const release = (slug: (typeof PROCESSES)[number]) =>
  buildPlannerModel({
    process: processModelOf(slug),
    levels: buildLevels(teamBacklogOf(slug)),
    teams: releaseTeams,
    tree: releaseTree,
    release: releaseShown,
    items: releaseFixture(slug).items,
    scopeIds: releaseFixture(slug).items.map((i) => i.id),
  });
const state = (text: string, badges: FindBadge[] = [], focus?: FindState["focus"]): FindState => ({
  text,
  badges,
  ...(focus ? { focus } : {}),
});
const hits = (board: FindBoard, find: FindState, chain?: ReadonlySet<number>): string[] =>
  [...(findMatches(board, find, chain)?.hits ?? [])].sort();

describe.each(PROCESSES)("findMatches on %s (042/FR-001, FR-007)", (slug) => {
  const model = release(slug);
  const board = boardOf(model);
  const grouped = model.lanes.some((l) => l.groups.some((g) => g.id === 100));

  it("finds a requirement by title and opens what holds it", () => {
    const result = findMatches(board, state("delete a card"));
    expect([...(result?.hits ?? [])]).toEqual(["item:112"]);
    expect([...(result?.open.cards ?? [])]).toEqual([110]);
    expect([...(result?.open.lanes ?? [])]).toEqual(["Mobile"]);
    expect(result?.lit).toContain("feat:110");
    expect(result?.lit).toContain(`epic:${String(grouped ? 100 : 0)}`);
    expect(result?.lit).not.toContain("feat:120");
  });

  it("finds by id and matches cards and groups", () => {
    expect(hits(board, state("#120"))).toEqual(["feat:120"]);
    expect(hits(board, state("vouchers"))).toEqual(["feat:120"]);
    expect(hits(board, state("checkout"))).toEqual(grouped ? ["epic:100"] : []);
  });

  it("does not search one character, and says when nothing drawn matches", () => {
    expect(findMatches(board, state("a"))).toBeUndefined();
    const none = findMatches(board, state("zzz"));
    expect([none?.hits.size, none?.undrawn]).toEqual([0, false]);
  });
});

describe("findMatches (042)", () => {
  const scrum = buildPlannerModel(
    plannerFixture("scrum", { kind: "node", path: "My Scrum project\\Release 1" }),
  );
  const board = boardOf(scrum);
  const model = release("scrum");
  const small = boardOf(model);

  it("matches the assignee without accents", () => {
    const item = board.items.get(211)!;
    const named: FindBoard = {
      ...board,
      items: new Map(board.items).set(211, { ...item, assignee: { name: "Zoë Ñandú" } }),
    };
    expect(hits(named, state("zoe nandu"))).toEqual(["item:211"]);
  });

  it("opens the finished link of a lane for a finished card", () => {
    const done: FindBoard = {
      ...small,
      lanes: model.lanes.map((lane) => ({
        ...lane,
        groups: lane.groups.map((g) => ({
          ...g,
          cards: g.cards.map((c) => (c.id === 120 ? { ...c, done: true } : c)),
        })),
      })),
    };
    const result = findMatches(done, state("apply a voucher"));
    expect([...(result?.open.done ?? [])]).toEqual(["done|Web"]);
    expect(result?.open.groups.size).toBe(0);
  });

  it("does not count a match the board holds but does not draw (FR-006)", () => {
    const held: FindBoard = {
      ...small,
      items: new Map(small.items).set(999, { id: 999, title: "Elsewhere", badges: [] }),
    };
    const result = findMatches(held, state("elsewhere"));
    expect([result?.hits.size, result?.undrawn]).toEqual([0, true]);
  });

  it("filters by badges: any ticked one, together with the text (FR-008)", () => {
    const badged = new Map(
      [...small.items].map(([id, i]) => [id, { ...i, badges: [] as FindBadge[] }]),
    );
    badged.set(112, { ...badged.get(112)!, badges: ["late"] });
    badged.set(121, { ...badged.get(121)!, badges: ["same"] });
    // Without the cards' own badges, which the items above no longer have.
    const lanes = model.lanes.map((lane) => ({
      ...lane,
      groups: lane.groups.map((g) => ({ ...g, cards: g.cards.map((c) => ({ ...c, badges: [] })) })),
    }));
    const b: FindBoard = { lanes, items: badged };
    expect(hits(b, state("", ["late"]))).toEqual(["item:112"]);
    expect(hits(b, state("", ["late", "same"]))).toEqual(["item:112", "item:121"]);
    expect(hits(b, state("voucher", ["late", "same"]))).toEqual(["item:121"]);
    expect(badgeCounts(b, ["sprint"]).map((r) => [r.badge, r.count])).toEqual(
      expect.arrayContaining([
        ["late", 1],
        ["sprint", 0],
        ["same", 1],
      ]),
    );
  });

  it("lights a card by a badge only when none of its items has it, never a group", () => {
    const withBadge = (items: FindBoard["items"]): FindBoard => ({
      items,
      lanes: model.lanes.map((lane) => ({
        ...lane,
        groups: lane.groups.map((g) => ({
          ...g,
          badges: ["late"],
          cards: g.cards.map((c) => (c.id === 120 ? { ...c, badges: ["late"] } : c)),
        })),
      })),
    });
    const plain = new Map([...small.items].map(([id, i]) => [id, { ...i, badges: [] }]));
    expect(hits(withBadge(plain), state("", ["late"]))).toEqual(["feat:120"]);
    const items = new Map(small.items);
    for (const [id, i] of items) items.set(id, { ...i, badges: [] });
    items.set(121, { ...items.get(121)!, badges: ["late"] });
    expect(hits(withBadge(items), state("", ["late"]))).toEqual(["item:121"]);
  });

  it("No sprint: items with no days, not those on a release-long team's release (060)", () => {
    const rows = badgeCounts(small);
    const count = rows.find((r) => r.badge === "noSprint")?.count;
    expect(count).toBe(hits(small, state("", ["noSprint"])).length);
    expect(hits(small, state("", ["noSprint"]))).toContain("item:111");
    const whole: FindBoard = {
      ...small,
      lanes: model.lanes.map((lane) => ({
        ...lane,
        groups: lane.groups.map((g) => ({
          ...g,
          cards: g.cards.map((c) => ({
            ...c,
            items: c.items.map((i) => (i.id === 111 ? { ...i, wholeRelease: true as const } : i)),
          })),
        })),
      })),
    };
    expect(hits(whole, state("", ["noSprint"]))).not.toContain("item:111");
  });

  it("a chain or an item narrows the matches to its ids", () => {
    const focus = { id: 121, chain: true };
    const chain = new Set([111, 121, 122]);
    expect(hits(small, state("", [], focus), chain)).toEqual(["item:111", "item:121", "item:122"]);
    expect(hits(small, state("voucher", [], focus), chain)).toEqual(["item:121", "item:122"]);
    expect(hits(small, state("", [], { id: 120, chain: false }))).toEqual(["feat:120"]);
  });
});

describe("folds and targets", () => {
  const model = release("scrum");
  const board = boardOf(model);
  const result = findMatches(board, state("voucher"))!;
  const none = {
    open: new Set<number>(),
    groupsOpen: new Set<number>(),
    unfolded: new Set<string>(),
    foldedLanes: new Set(["Web"]),
  };

  it("adds what the search opens, and keeps only Epics and Features", () => {
    const layer = mergeFolds(none, result.open);
    expect([...layer.open]).toEqual([120]);
    expect([...layer.groupsOpen]).toEqual([100]);
    expect(layer.foldedLanes.size).toBe(0);
    expect(mergeFolds(layer, result.open)).toEqual(layer);
    expect(mergeFolds(layer, result.open).open).toBe(layer.open);
    expect(keepParents(none, result.open)).toEqual({
      open: layer.open,
      groupsOpen: layer.groupsOpen,
    });
  });

  it("walks the drawn matches lane by lane, left to right, then down (FR-002)", () => {
    const layout = layoutTeams({
      lanes: toLayoutLanes(model),
      releaseStart: parseDay("2026-01-05")!,
      releaseEnd: parseDay("2026-02-02")!,
      pxPerWeek: 180,
      ...mergeFolds(none, result.open),
      density: "compact",
      show: { done: true, doneFeatures: false, emptyFeatures: false, bugs: true },
    });
    const targets = findTargets(layout, result.hits);
    expect(targets.map((t) => t.token)).toEqual(
      ["feat:120", "item:121", "item:122", "item:123"].filter((t) => result.hits.has(t)),
    );
    expect(targets).toHaveLength(result.hits.size);
  });
});
