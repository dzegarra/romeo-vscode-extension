import { describe, expect, it } from "vitest";
import { moveRoute } from "../components/PreviewLayer/PreviewLayer.tsx";
import { buildBoardModel, layoutBoard, type BoardView } from "./board.ts";
import { OPTIONS, SIX_ITEMS, SIX_SUGGESTIONS, planModelOf, sixAnswer } from "./fixtures.ts";
import { previewOverlay } from "./useSuggestionBoard.ts";

const view: BoardView = {
  open: new Set([401]),
  unfolded: new Set(),
  groupsOpen: new Set([400]),
  foldedLanes: new Set(),
  density: "compact",
  pxPerWeek: 80,
};
const modelOf = (plan: ReturnType<typeof planModelOf>["plan"]) =>
  buildBoardModel({ plan, options: OPTIONS, epicColours: {}, light: false })!;

describe("the overlay of a previewed move (043/FR-013)", () => {
  it("draws the faded card in its place, and both arrows from there", () => {
    const plan = planModelOf(SIX_ITEMS).plan;
    const proposed = sixAnswer(1).preview!;
    const real = modelOf(plan);
    const before = layoutBoard(real, view);
    const after = layoutBoard(modelOf(proposed), view, { model: real, ids: [404] });
    const overlay = previewOverlay(
      SIX_SUGGESTIONS.items[0]!.options[0]!.edit,
      { board: before, plan },
      { board: after, plan: proposed },
      view.pxPerWeek,
    );
    const place = after.layout.held.get(404)!;
    expect(place).toEqual(before.layout.itemRects.get(404));
    expect(overlay.ghosts.map((g) => g.rect)).toEqual([place]);
    expect(overlay.moves).toEqual([{ from: place, to: after.layout.itemRects.get(404) }]);
    expect(overlay.frames).toEqual([after.layout.itemRects.get(404)]);
    // The late arrow it loses ends at the faded card.
    expect(overlay.removed).toHaveLength(1);
    const end = /([\d.]+) ([\d.]+)$/.exec(overlay.removed[0]!.d!)!;
    expect(Number(end[2])).toBeGreaterThanOrEqual(place.y);
    expect(Number(end[2])).toBeLessThanOrEqual(place.y + place.h);
    expect(Math.abs(Number(end[1]) - (place.x + place.w))).toBeLessThanOrEqual(12);
  });
});

describe("moveRoute", () => {
  const at = (x: number, y: number) => ({ x, y, w: 140, h: 48 });

  it("goes straight to the card next to it", () => {
    expect(moveRoute(at(0, 100), at(160, 100))).toBe("M 140 124 L 152 124");
  });

  it("goes over the cards of its row", () => {
    expect(moveRoute(at(0, 100), at(320, 100))).toBe("M 70 100 L 70 90 L 390 90 L 390 94");
  });

  it("goes to another row by the room between two columns", () => {
    expect(moveRoute(at(0, 100), at(320, 228))).toBe(
      "M 140 124 L 150 124 L 150 218 L 390 218 L 390 222",
    );
  });

  it("goes to a row of its own column from the side", () => {
    expect(moveRoute(at(160, 100), at(160, 228))).toBe("M 160 124 L 150 124 L 150 252 L 154 252");
  });
});
