import { describe, expect, it } from "vitest";
import {
  buildArrows,
  relatedPath,
  type ArrowModel,
  type ArrowScene,
  type Endpoint,
} from "./arrows";
import type { PlannerArrow } from "./links";
import { tagWidth, type Box } from "./routes";

// Sprints of 160 px from x = 200 (boundaries 200 + 160 k); cards inset by 10 px; rows 62 px apart
const boundaries = Array.from({ length: 20 }, (_, k) => 200 + k * 160);
const card = (sprint: number, row: number, h = 46): Box => ({
  x: 200 + sprint * 160 + 10,
  y: 100 + row * 62,
  w: 140,
  h,
});
const end = (id: number, rect: Box, lane = "A", extra: Partial<Endpoint> = {}): Endpoint => ({
  rect,
  lane,
  tokens: [`card:${String(id)}`],
  real: true,
  ...extra,
});

const items = [
  { id: 1, level: "requirement" as const, parentId: 10 },
  { id: 2, level: "requirement" as const, parentId: 20 },
  { id: 3, level: "requirement" as const, parentId: 10 },
  { id: 4, level: "bug" as const, parentId: 20 },
  { id: 5, level: "requirement" as const, parentId: 30 },
];
const model = (arrows: PlannerArrow[]): ArrowModel => ({
  items,
  arrows,
  featureArrows: [],
  related: [{ a: 1, b: 2 }],
});
const scene = (ends: Record<number, Endpoint>, extra: Partial<ArrowScene> = {}): ArrowScene => ({
  pxPerWeek: 80,
  boundaries,
  rowPitch: 62,
  entry: "auto",
  card: (id) => ends[id],
  sprintTag: (id) => `S${String(id + 100)}`,
  ...extra,
});
const show = { arrows: true, related: true, bugs: true };

describe("buildArrows (PLANNER-55, PLANNER-56)", () => {
  it("draws a dependency between two cards, a chevron for neighbours, tags for the others", () => {
    const ends = { 1: end(1, card(0, 0)), 2: end(2, card(1, 0)), 3: end(3, card(2, 3)) };
    const { arrows } = buildArrows(
      model([
        { from: 1, to: 2, kind: "earlier" },
        { from: 1, to: 3, kind: "late" },
      ]),
      scene(ends),
      show,
    );
    expect(arrows.map((a) => a.key)).toEqual(["1>2", "1>3"]);
    expect(arrows[0]?.chevron).toBeDefined();
    expect(arrows[0]?.tags).toBeUndefined();
    expect(arrows[1]?.kind).toBe("late");
    expect(arrows[1]?.d).toBeDefined();
    expect(arrows[1]?.tags?.map((tag) => tag.id)).toEqual([3, 1]);
    expect(arrows[1]?.tags?.[0]?.text).toBe("→ #3 · S103");
    expect(arrows[1]?.unfold).toBeUndefined();
  });

  it("leaves out an arrow to a bug with bugs hidden, and arrows altogether when hidden", () => {
    const ends = { 1: end(1, card(0, 0)), 4: end(4, card(3, 0)) };
    const m = model([{ from: 1, to: 4, kind: "late" }]);
    expect(buildArrows(m, scene(ends), show).arrows).toHaveLength(1);
    expect(buildArrows(m, scene(ends), { ...show, bugs: false }).arrows).toEqual([]);
    expect(buildArrows(m, scene(ends), { ...show, arrows: false }).arrows).toEqual([]);
  });

  it("runs the rail at the boundary of the source's cadence when the end carries its own", () => {
    const ends = {
      1: end(1, { x: 214, y: 100, w: 216, h: 46 }, "A", { boundaries: [200, 440, 680] }),
      3: end(3, { x: 694, y: 300, w: 100, h: 46 }),
    };
    const { arrows } = buildArrows(model([{ from: 1, to: 3, kind: "earlier" }]), scene(ends), show);
    expect(arrows[0]?.d).toContain("440");
  });
});

describe("long links, stubs and tags (PLANNER-60)", () => {
  const far = {
    1: end(1, card(0, 0), "A"),
    2: end(2, card(2, 4), "B"),
    3: end(3, card(5, 4), "B"),
    5: end(5, card(0, 12), "A"),
  };
  const arrows = buildArrows(
    model([
      { from: 1, to: 2, kind: "late" },
      { from: 1, to: 3, kind: "earlier" },
      { from: 1, to: 5, kind: "earlier" },
    ]),
    scene(far),
    show,
  ).arrows;

  it("another lane or far away: stubs are the first and last pieces of the route", () => {
    expect(arrows.every((a) => a.long)).toBe(true);
    for (const arrow of arrows) {
      expect(arrow.long?.out.split(" ").slice(0, 3)).toEqual(arrow.d?.split(" ").slice(0, 3));
      expect(arrow.long?.into.split(" ").slice(-2)).toEqual(arrow.d?.split(" ").slice(-2));
    }
  });

  it("the links out of one card leave at separate heights", () => {
    const starts = arrows.map((a) => a.d?.split(" ")[2]);
    expect(new Set(starts).size).toBe(3);
  });

  it("tags that can show together never cover each other", () => {
    const boxes = arrows.flatMap((arrow) =>
      (arrow.tags ?? []).map((tag) => {
        const w = tagWidth(tag.text);
        const offset = { start: 0, end: w, center: w / 2 }[tag.align];
        return { x: tag.x - offset, y: tag.y - 9, w, h: 18 };
      }),
    );
    expect(boxes).toHaveLength(6);
    for (const [i, a] of boxes.entries())
      for (const [j, b] of boxes.entries())
        if (i !== j)
          expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(
            false,
          );
  });
});

describe("roll-ups between closed Features and folded Epics (PLANNER-56, PLANNER-159)", () => {
  it("one per pair of cards, with the worst kind, the count and what a click unfolds", () => {
    const m: ArrowModel = {
      ...model([
        { from: 1, to: 2, kind: "earlier" },
        { from: 3, to: 2, kind: "late" },
      ]),
      featureArrows: [
        { from: 10, to: 20, count: 1, worst: "earlier" },
        { from: 11, to: 20, count: 1, worst: "late" },
      ],
    };
    const folded = end(0, card(0, 0), "A", { real: false, tokens: ["epic:1"], flash: "epic:1" });
    const target = end(0, card(0, 3), "A", { real: false, tokens: ["feat:20"] });
    const { arrows } = buildArrows(
      m,
      scene(
        {},
        {
          feature: (id) => (id === 20 ? target : folded),
        },
      ),
      show,
    );
    const roll = arrows.find((a) => a.count !== undefined);
    expect(arrows).toHaveLength(1);
    expect(roll).toMatchObject({ count: 2, kind: "late" });
    expect(roll?.tip).toContain("2 links");
    expect(roll?.link).toBeUndefined();
    expect(roll?.unfold?.ids.sort()).toEqual([1, 2, 3]);
  });

  it("a PBI arrow into a closed card names the end and unfolds it, keeping the other card in place", () => {
    const ends = {
      1: end(1, card(0, 0)),
      2: end(2, card(1, 3), "A", { real: false, tag: "#2", tokens: ["feat:20"] }),
    };
    const { arrows } = buildArrows(model([{ from: 1, to: 2, kind: "same" }]), scene(ends), show);
    expect(arrows[0]?.label?.text).toBe("#2");
    expect(arrows[0]?.tags).toBeUndefined();
    expect(arrows[0]?.unfold).toEqual({ ids: [2], anchor: undefined });
  });
});

describe("Related lines", () => {
  it("are dotted lines between two boxes on screen, and hidden on request", () => {
    const boxes = new Map([
      [1, card(0, 0)],
      [2, card(2, 2)],
    ]);
    const ends = { 1: end(1, card(0, 0)) };
    expect(buildArrows(model([]), scene(ends), show, boxes).related.map((r) => r.key)).toEqual([
      "1~2",
    ]);
    expect(buildArrows(model([]), scene(ends), { ...show, related: false }, boxes).related).toEqual(
      [],
    );
  });

  it("relatedPath leaves the nearest sides", () => {
    const from = { x: 0, y: 0, w: 100, h: 30 };
    expect(relatedPath(from, { x: 200, y: 60, w: 100, h: 30 })).toMatch(/^M 100 15 L 108 15/);
    expect(relatedPath(from, { x: 0, y: 60, w: 100, h: 30 })).toContain("-6");
  });
});
