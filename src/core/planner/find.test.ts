import { describe, expect, it } from "vitest";
import type { Filter } from "../find/filters";
import type { FindBadge, FindState } from "../find/query";
import { parseDay } from "./dates";
import { DEFAULT_PX_PER_WEEK } from "./geometry";
import {
  findExamples,
  findProperties,
  findMatches,
  findTargets,
  findValues,
  keepParents,
  mergeFolds,
  opensOf,
} from "./find";
import type { FindBoard } from "./find";
import { layoutTeams, type TeamsLayoutInput } from "./layout";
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
  filters: badges.length ? [{ property: "badges", values: badges }] : [],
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

  it("gives examples that find something drawn", () => {
    const examples = findExamples(board);
    expect(examples.length).toBeGreaterThan(1);
    for (const text of examples) expect(hits(board, state(text))).not.toEqual([]);
  });

  it("takes similar words, of an Epic too, only when nothing has the ones typed", () => {
    expect(hits(board, state("vuochers"))).toEqual(["feat:120", "item:121", "item:122"]);
    expect(findMatches(board, state("vuochers"))?.similar).toBe(true);
    expect(hits(board, state("chekcout"))).toEqual(grouped ? ["epic:100"] : []);
    expect(findMatches(board, state("vouchers"))?.similar).toBe(false);
  });

  it("does not search one character, and says when nothing drawn matches", () => {
    expect(findMatches(board, state("a"))).toBeUndefined();
    const none = findMatches(board, state("zzz"));
    expect([none?.hits.size, none?.undrawn]).toEqual([0, false]);
  });
});

/** The Badges values of a board, with how many items each lights. */
const badgeCounts = (board: FindBoard, ticked: readonly string[] = []) =>
  findValues(board, "badges", ticked).rows.map(({ key, count }) => ({ badge: key, count }));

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
      items: new Map(board.items).set(211, {
        ...item,
        assignee: { key: "zoe", name: "Zoë Ñandú" },
      }),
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
      items: new Map(small.items).set(999, { id: 999, type: "", title: "Elsewhere", badges: [] }),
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
    const targets = findTargets(layout, result.places);
    expect(targets.map((t) => t.token)).toEqual(
      ["feat:120", "item:121", "item:122", "item:123"].filter((t) => result.hits.has(t)),
    );
    expect(targets).toHaveLength(result.hits.size);
  });
});

const filtered = (...filters: Filter[]): FindState => ({ text: "", filters });
const only = (property: Filter["property"], ...values: string[]): Filter => ({ property, values });

describe.each(PROCESSES)("filters on %s (062/FR-003, FR-004, FR-007)", (slug) => {
  const model = release(slug);
  const board: FindBoard = boardOf(model);
  const work = [...board.items.values()];
  const typeRows = findValues(board, "type").rows;

  it("matches every level by type and state, and counts what it lights", () => {
    for (const property of ["type", "state"] as const) {
      const rows = findValues(board, property).rows;
      expect(rows.length).toBeGreaterThan(0);
      for (const { key, count } of rows)
        expect(hits(board, filtered(only(property, key)))).toHaveLength(count);
    }
    const all = findMatches(board, filtered(only("type", ...typeRows.map((r) => r.key))));
    const tokens = [...(all?.hits ?? [])].map((token) => token.split(":")[0]);
    expect(new Set(tokens)).toContain("item");
    expect(new Set(tokens)).toContain("feat");
  });

  it("never matches a card or a group by Effort None", () => {
    const requirements = [
      ...new Set(model.items.filter((i) => /requirement|bug/.test(i.level)).map((i) => i.type)),
    ];
    const known: FindBoard = { ...board, typesWith: { effort: requirements } };
    const none: Filter = { property: "effort", values: [], none: true };
    const found = hits(known, filtered(none));
    expect(found).toHaveLength(findValues(known, "effort").none!);
    expect(found.every((token) => token.startsWith("item:"))).toBe(true);
    // Not read yet: nothing is "None".
    expect(hits(board, filtered(none))).toEqual([]);
    expect(work.length).toBeGreaterThan(found.length);
  });
});

describe("filters and hidden matches (062)", () => {
  const model = release("scrum");
  const base = boardOf(model);
  const tagged = (ids: number[]): FindBoard => ({
    ...base,
    items: new Map(
      [...base.items].map(([id, i]) => [id, { ...i, tags: ids.includes(id) ? ["Api"] : [] }]),
    ),
  });
  const board = tagged([100, 112, 120, 121]);
  const state = filtered(only("tags", "api"));
  const result = findMatches(board, state)!;
  const input: TeamsLayoutInput = {
    lanes: toLayoutLanes(model),
    releaseStart: parseDay("2026-01-05")!,
    releaseEnd: parseDay("2026-02-02")!,
    pxPerWeek: 180,
    open: new Set(),
    groupsOpen: new Set(),
    unfolded: new Set(),
    foldedLanes: new Set(),
    density: "compact",
    show: { done: true, doneFeatures: false, emptyFeatures: false, bugs: true },
  };

  it("opens nothing at once with filters alone; text or a chain does", () => {
    expect(result.atOnce).toBe(false);
    expect(findMatches(board, { ...state, text: "voucher" })?.atOnce).toBe(true);
    expect(findMatches(board, { ...state, focus: { id: 121, chain: false } })?.atOnce).toBe(true);
    expect([...result.open.cards].sort((a, b) => a - b)).toEqual([110, 120]);
  });

  it("walks the same matches in the same order whatever is folded", () => {
    const folded = findTargets(layoutTeams(input), result.places);
    const open = findTargets(
      layoutTeams({ ...input, ...mergeFolds(input, result.open) }),
      result.places,
    );
    const lanesFolded = findTargets(
      layoutTeams({ ...input, foldedLanes: new Set(model.lanes.map((l) => l.team)) }),
      result.places,
    );
    const tokens = [...result.places.keys()];
    expect(tokens).toHaveLength(result.hits.size);
    for (const targets of [folded, open, lanesFolded])
      expect(targets.map((t) => t.token)).toEqual(tokens);
    expect(open.some((t) => t.hidden)).toBe(false);
    expect(lanesFolded.every((t) => t.hidden)).toBe(true);
  });

  it("puts a hidden match on the nearest drawn box, and says what opens it", () => {
    const groupsOpen = new Set([100]);
    const layout = layoutTeams({ ...input, groupsOpen });
    const target = findTargets(layout, result.places).find((t) => t.token === "item:112")!;
    const place = result.places.get("item:112")!;
    const card = layout.cardRects.get(`110|${place.lane}`)!;
    expect(target).toMatchObject({ hidden: true, x: card.x, y: card.y });
    const one = opensOf(place);
    expect([[...one.cards], [...one.groups], [...one.lanes]]).toEqual([[110], [100], ["Mobile"]]);
  });

  it("counts a group of finished cards alone as not drawn", () => {
    const done: FindBoard = {
      ...tagged([100]),
      lanes: model.lanes.map((lane) => ({
        ...lane,
        groups: lane.groups.map((g) => ({
          ...g,
          cards: g.cards.map((c) => ({ ...c, done: true })),
        })),
      })),
    };
    const found = findMatches(done, state)!;
    expect([found.hits.size, found.undrawn]).toEqual([0, true]);
  });

  it("lists types from the top and states in workflow order", () => {
    const rows = findValues(board, "type").rows.map((r) => r.key);
    expect(rows.indexOf(board.items.get(100)!.type)).toBe(0);
    const states = [...new Set([...board.items.values()].map((i) => i.state!))];
    const workflow = [...states].sort((a, b) => b.localeCompare(a));
    const ordered = findValues(
      {
        ...board,
        types: rows.map((name) => ({ name, states: workflow.map((s) => ({ name: s })) })),
      },
      "state",
    ).rows.map((r) => r.key);
    expect(ordered).toEqual(workflow.filter((s) => ordered.includes(s)));
    expect(findValues(board, "badges", ["sprint"]).rows.map((r) => r.key)).toContain("sprint");
  });
});

describe.each(PROCESSES)("walk order on %s (042/FR-002)", (slug) => {
  const model = release(slug);
  const span = { start: parseDay("2026-01-05")!, end: parseDay("2026-02-02")! };
  const lanesOf = (doneCard?: number) =>
    model.lanes.map((lane) => ({
      ...lane,
      groups: lane.groups.map((g) => ({
        ...g,
        cards: g.cards.map((c) => (c.id === doneCard ? { ...c, done: true } : c)),
      })),
    }));

  // As planned, and with one card finished: it goes under its lane's finished link.
  it.each([undefined, 120])("is the drawn boxes from the left, then down (%s done)", (done) => {
    const lanes = lanesOf(done);
    const board: FindBoard = { ...boardOf(model), lanes, release: span };
    const types = findValues(board, "type").rows.map((r) => r.key);
    const { places, hits: found } = findMatches(board, filtered(only("type", ...types)))!;
    const input: TeamsLayoutInput = {
      lanes: toLayoutLanes({ ...model, lanes }),
      releaseStart: span.start,
      releaseEnd: span.end,
      pxPerWeek: DEFAULT_PX_PER_WEEK,
      open: new Set(),
      groupsOpen: new Set(),
      unfolded: new Set(),
      foldedLanes: new Set(),
      density: "compact",
      show: { done: true, doneFeatures: false, emptyFeatures: false, bugs: true },
    };
    const cards = lanes.flatMap((l) => l.groups.flatMap((g) => g.cards));
    const layout = layoutTeams({
      ...input,
      open: new Set(cards.map((c) => c.id)),
      groupsOpen: new Set(lanes.flatMap((l) => l.groups.map((g) => g.id))),
      unfolded: new Set(lanes.map((l) => `done|${l.team}`)),
    });
    const targets = findTargets(layout, places);
    expect(targets).toHaveLength(found.size);
    expect(targets.some((t) => t.hidden)).toBe(false);
    const laneAt = (y: number) => layout.lanes.findIndex((l) => y >= l.y && y < l.y + l.h);
    const drawn = [...targets].sort((a, b) => laneAt(a.y) - laneAt(b.y) || a.x - b.x || a.y - b.y);
    expect(targets.map((t) => t.token)).toEqual(drawn.map((t) => t.token));
    // Folded, the same targets in the same order.
    expect(findTargets(layoutTeams(input), places).map((t) => t.token)).toEqual(
      targets.map((t) => t.token),
    );
  });
});

describe("findProperties (062/FR-002)", () => {
  const small = boardOf(release("scrum"));

  it("offers none without an item", () => {
    expect(findProperties({ lanes: [], items: new Map() }, ["tags"])).toEqual([]);
  });

  it("offers Effort while a work item may have it, and keeps a filtered property", () => {
    const items = new Map([...small.items].map(([id, item]) => [id, { ...item }]));
    for (const item of items.values()) delete item.effort;
    const none: FindBoard = { lanes: small.lanes, items, typesWith: { effort: [] } };
    expect(findProperties({ lanes: small.lanes, items })).toContain("effort");
    expect(findProperties(none)).not.toContain("effort");
    expect(findProperties(none, ["effort"])).toContain("effort");
    const types = [...new Set([...items.values()].map((item) => item.type))];
    expect(findProperties({ ...none, typesWith: { effort: types } })).toContain("effort");
  });
});
