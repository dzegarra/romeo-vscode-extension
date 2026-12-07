import { describe, expect, it } from "vitest";
import {
  areNeighbours,
  CHANNEL,
  chevronPath,
  entryOffset,
  entrySide,
  HEAD,
  isLongLink,
  LAST_PIECE,
  routeArrow,
  roundedPath,
  routeEnd,
  routeStart,
  STUB,
  spreadTags,
  tagSpots,
  tagWidth,
  type Box,
  type Pt,
  type RouteContext,
} from "./routes";

// Sprints of 160 px from x = 200, boundaries at 200 + 160 k; cards inset by 4 px: x = 200 + n * 160 + 4
const ctx: RouteContext = { boundaries: Array.from({ length: 20 }, (_, k) => 200 + k * 160) };
const card = (col: number, y: number, h = 46, w = 152): Box => ({
  x: 200 + col * 160 + 4,
  y,
  w,
  h,
});
const pt = (points: readonly Pt[], index: number): Pt => points[index] ?? { x: NaN, y: NaN };
const lastLength = (points: readonly Pt[]): number => {
  const a = pt(points, points.length - 2);
  const b = pt(points, points.length - 1);
  return Math.hypot(b.x - a.x, b.y - a.y);
};

describe("roundedPath (PLANNER-56)", () => {
  it("stops the line where the head starts", () => {
    expect(
      roundedPath([
        { x: 0, y: 0 },
        { x: 40, y: 0 },
      ]),
    ).toBe(`M 0 0 L ${String(40 - HEAD)} 0`);
  });

  it("rounds a corner and keeps a corner sharp when a piece is shorter than 4 px", () => {
    const round = roundedPath(
      [
        { x: 0, y: 0 },
        { x: 40, y: 0 },
        { x: 40, y: 40 },
      ],
      6,
      0,
    );
    expect(round).toContain("Q 40 0");
    const sharp = roundedPath(
      [
        { x: 0, y: 0 },
        { x: 3, y: 0 },
        { x: 3, y: 40 },
      ],
      6,
      0,
    );
    expect(sharp).not.toContain("Q");
  });
});

describe("roundedPath: a last piece shorter than the head", () => {
  it("into a card from the row gap, CHANNEL px below it: the line ends between the corner and the card, pointing at it", () => {
    // Along the gap under a card whose bottom is at y 100, then up into it (the 1816 → 1817 report)
    const d = roundedPath([
      { x: 0, y: 100 + CHANNEL },
      { x: 40, y: 100 + CHANNEL },
      { x: 40, y: 100 },
    ]);
    const [x = 0, y = 0] = d.split(" ").slice(-2).map(Number);
    expect(x).toBe(40);
    // Short of the corner (it does not turn back down), still below the card
    expect(y).toBeLessThan(100 + CHANNEL);
    expect(y).toBeGreaterThan(100);
  });
});

describe("chevrons (PLANNER-57)", () => {
  it("are used for neighbours: the target starts within 24 px after the source ends, in the same rows", () => {
    const a = card(0, 100);
    expect(areNeighbours(a, card(1, 100))).toBe(true);
    expect(areNeighbours(a, card(1, 100 + 62))).toBe(false);
    expect(areNeighbours(a, card(3, 100))).toBe(false);
    expect(routeArrow(a, card(1, 110), ctx).kind).toBe("chevron");
    expect(chevronPath(a, card(1, 100))).toMatch(
      /^M [\d.]+ [\d.]+ L [\d.]+ [\d.]+ L [\d.]+ [\d.]+$/,
    );
  });
  it("are used in the People layout too, where the other arrows enter from below", () => {
    expect(routeArrow(card(0, 100), card(1, 100), { ...ctx, entry: "bottom" }).kind).toBe(
      "chevron",
    );
  });
});

/** The distance from a point to a polyline */
const distance = (point: Pt, points: readonly Pt[]): number =>
  Math.min(
    ...points.slice(1).map((b, index) => {
      const a = pt(points, index);
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const t = Math.max(
        0,
        Math.min(1, ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / length ** 2),
      );
      return Math.hypot(point.x - (a.x + t * (b.x - a.x)), point.y - (a.y + t * (b.y - a.y)));
    }),
  );

describe("long links on their route in Teams (PLANNER-60)", () => {
  // Another lane, two rows down and two columns on: the route goes down the rail and into the top of the target
  const from = card(0, 100);
  const to = card(2, 400);
  const route = routeArrow(from, to, ctx);

  it("draws the stubs as the first and the last pieces of the route", () => {
    expect(route.side).toBe("top");
    const out = routeStart(route.points);
    const into = routeEnd(route.points);
    expect(out[0]).toEqual(pt(route.points, 0));
    expect(into.at(-1)).toEqual(route.points.at(-1));
    for (const point of [...out, ...into]) {
      expect(distance(point, route.points)).toBeLessThan(0.5);
    }
    const length = (points: readonly Pt[]) =>
      points
        .slice(1)
        .reduce(
          (sum, b, index) => sum + Math.hypot(b.x - pt(points, index).x, b.y - pt(points, index).y),
          0,
        );
    expect(length(out)).toBeCloseTo(STUB);
    expect(length(into)).toBeCloseTo(STUB);
  });

  it("puts the tags on the route: in the row gap under the source, and before the corner into the target", () => {
    const spots = tagSpots(route.points, from, to);
    expect(distance(spots.out, route.points)).toBeLessThan(0.5);
    expect(distance(spots.into, route.points)).toBeLessThan(0.5);
    expect(spots.out).toMatchObject({ align: "center", y: from.y + from.h + 4 });
    expect(spots.into.align).toBe("end");
    expect(spots.into.y).toBeLessThan(to.y);
    expect(spots.into.x).toBeLessThan(route.points.at(-1)?.x ?? 0);
  });

  it("leaves at its own height when its card has several long links", () => {
    const first = routeArrow(from, to, ctx, 0, 1, -10);
    const second = routeArrow(from, card(3, 400), ctx, 0, 1, 10);
    expect(pt(second.points, 0).y - pt(first.points, 0).y).toBe(20);
  });

  it("spreads the tags of long links that go the same way along their shared line", () => {
    const width = tagWidth("→ #12345 · S129");
    // Two links out of one card down the same rail: the second tag goes further down the rail
    const lower = card(3, 400);
    const outs = [
      tagSpots(routeArrow(from, to, ctx, 0, 1, -10).points, from, to).out,
      tagSpots(routeArrow(from, lower, ctx, 0, 1, 10).points, from, lower).out,
    ];
    expect(pt(outs, 1)).toMatchObject({ x: pt(outs, 0).x, y: pt(outs, 0).y });
    const down = spreadTags(outs.map((spot) => ({ ...spot, width })));
    expect(pt(down, 0)).toEqual({ x: pt(outs, 0).x, y: pt(outs, 0).y });
    expect(pt(down, 1).x).toBe(pt(outs, 1).x);
    expect(pt(down, 1).y - pt(down, 0).y).toBeGreaterThanOrEqual(18);
    // Two links into one card along the same row gap: the second tag goes back along it, away from the target
    const a = card(0, 200);
    const b = card(1, 260);
    const intos = [
      tagSpots(routeArrow(a, to, ctx, 0, 2).points, a, to).into,
      tagSpots(routeArrow(b, to, ctx, 1, 2).points, b, to).into,
    ];
    expect(pt(intos, 1).y).toBe(pt(intos, 0).y);
    const back = spreadTags(intos.map((spot) => ({ ...spot, width })));
    expect(pt(back, 1).y).toBe(pt(intos, 1).y);
    expect(Math.abs(pt(back, 1).x - pt(back, 0).x)).toBeGreaterThanOrEqual(width);
  });

  it("lets two tags overlap when no card shows both", () => {
    const spots = [
      { x: 0, y: 0, align: "start" as const, width: 80, keys: ["pbi:1", "pbi:2"] },
      {
        x: 10,
        y: 0,
        align: "start" as const,
        width: 80,
        keys: ["pbi:3", "pbi:4"],
        slide: { x: 1, y: 0 },
      },
      {
        x: 20,
        y: 0,
        align: "start" as const,
        width: 80,
        keys: ["pbi:2", "pbi:5"],
        slide: { x: 1, y: 0 },
      },
    ];
    const placed = spreadTags(spots);
    expect(pt(placed, 1)).toEqual({ x: 10, y: 0 });
    // The third one shows with the first (pbi:2 lights both): it slides clear of it
    expect(pt(placed, 2).x).toBeGreaterThanOrEqual(80);
  });

  it("leaves tags that do not touch where they are", () => {
    const spots = [
      { x: 0, y: 0, align: "start" as const, width: 80 },
      { x: 0, y: 30, align: "start" as const, width: 80 },
    ];
    expect(spreadTags(spots)).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 30 },
    ]);
  });

  it("puts the tag before the stub on a line that comes in from the side", () => {
    const target = card(8, 100);
    const straight = routeArrow(from, target, ctx);
    const spots = tagSpots(straight.points, from, target);
    expect(spots.into).toMatchObject({ align: "end", x: target.x - STUB - 2, y: 123 });
    expect(spots.out).toMatchObject({ align: "start", x: from.x + from.w + STUB + 2 });
  });
});

describe("routeArrow (PLANNER-56)", () => {
  it("enters from the side when the run before the target is long enough", () => {
    const from = card(0, 100);
    const to = card(3, 100 + 20, 24, 152);
    expect(entrySide(from, to, ctx)).toBe("left");
    const route = routeArrow(from, to, ctx);
    expect(route.kind).toBe("line");
    expect(lastLength(route.points)).toBeGreaterThanOrEqual(LAST_PIECE);
    expect(route.points.at(-1)).toMatchObject({ x: to.x });
  });

  it("comes in through the row gap, from the top when the target is below", () => {
    const from = card(0, 100);
    const to = card(1, 200);
    const route = routeArrow(from, to, ctx);
    expect(route.side).toBe("top");
    expect(route.points.at(-1)).toMatchObject({ y: 200 });
    // The horizontal run is in the middle of the 8 px gap above the target (Compact rows), the vertical one in the gap between the columns
    expect(lastLength(route.points)).toBe(CHANNEL);
    expect(pt(route.points, 2)).toMatchObject({ x: 200 + 160, y: 200 - CHANNEL });
  });

  it("comes in from the bottom when the target is above", () => {
    const route = routeArrow(card(0, 200), card(1, 100), ctx);
    expect(route.side).toBe("bottom");
    expect(route.points.at(-1)).toMatchObject({ y: 146 });
    expect(pt(route.points, 2).y).toBe(146 + CHANNEL);
  });

  it("goes back from the left edge into the right edge of a target far to the left", () => {
    const from = card(5, 100);
    const to = card(1, 100);
    expect(entrySide(from, to, ctx)).toBe("right");
    const route = routeArrow(from, to, ctx);
    expect(pt(route.points, 0)).toMatchObject({ x: from.x });
    expect(route.points.at(-1)).toMatchObject({ x: to.x + to.w });
    expect(lastLength(route.points)).toBeGreaterThanOrEqual(LAST_PIECE);
  });

  it("goes straight down between two stacked cards one row apart", () => {
    const route = routeArrow(card(1, 100), card(1, 162), ctx);
    expect(route.points).toHaveLength(2);
    expect(pt(route.points, 0).x).toBe(pt(route.points, 1).x);
    expect(lastLength(route.points)).toBeGreaterThanOrEqual(LAST_PIECE);
  });

  it("comes in from below in the People rows (neighbours aside: a chevron)", () => {
    const people: RouteContext = { ...ctx, entry: "bottom" };
    const route = routeArrow(card(1, 100), card(3, 100), people);
    expect(route.kind).toBe("line");
    expect(route.side).toBe("bottom");
  });

  it("separates the arrows that enter the same card 16 px apart", () => {
    const from = card(0, 100);
    const to = card(1, 200);
    const first = routeArrow(from, to, ctx, 0, 2).points.at(-1);
    const second = routeArrow(from, to, ctx, 1, 2).points.at(-1);
    expect((second?.x ?? 0) - (first?.x ?? 0)).toBe(16);
    expect(entryOffset(0, 3, 24)).toBeLessThan(entryOffset(2, 3, 24));
    expect(entryOffset(0, 1, 24)).toBe(12);
  });
});

describe("long links (PLANNER-60)", () => {
  it("are in another lane, or far away", () => {
    const a = card(0, 100);
    expect(isLongLink(a, card(1, 300), { sameLane: true, rowPitch: 62, pxPerWeek: 80 })).toBe(
      false,
    );
    expect(isLongLink(a, card(1, 300), { sameLane: false, rowPitch: 62, pxPerWeek: 80 })).toBe(
      true,
    );
    expect(
      isLongLink(a, card(1, 100 + 7 * 62), { sameLane: true, rowPitch: 62, pxPerWeek: 80 }),
    ).toBe(true);
    expect(isLongLink(a, card(8, 100), { sameLane: true, rowPitch: 62, pxPerWeek: 80 })).toBe(true);
  });
});

describe("rails at the sprint boundary of the source (day ranges)", () => {
  it("runs the vertical piece in the inset gap at the end of the source's sprint, whatever the cadence", () => {
    // A 3-week cadence (240 px at 80 px a week): boundaries at 200, 440, 680
    const wide: RouteContext = { boundaries: [200, 440, 680, 920] };
    const from: Box = { x: 214, y: 100, w: 216, h: 46 }; // inset 10 inside [200, 440)
    const to: Box = { x: 694, y: 300, w: 216, h: 46 };
    const route = routeArrow(from, to, wide);
    expect(route.side).toBe("top");
    expect(pt(route.points, 1).x).toBe(440);
    expect(pt(route.points, 2).x).toBe(440);
  });

  it("a card ending within 3 px of a boundary takes the next one; going back uses the one before", () => {
    const ctx2: RouteContext = { boundaries: [200, 440, 680] };
    const flush: Box = { x: 224, y: 100, w: 216, h: 46 };
    const far: Box = { x: 690, y: 300, w: 100, h: 46 };
    expect(pt(routeArrow(flush, far, ctx2).points, 1).x).toBe(680);
    const back = routeArrow(
      { x: 460, y: 100, w: 100, h: 46 },
      { x: 214, y: 300, w: 100, h: 46 },
      ctx2,
    );
    expect(pt(back.points, 1).x).toBe(440);
  });
});
