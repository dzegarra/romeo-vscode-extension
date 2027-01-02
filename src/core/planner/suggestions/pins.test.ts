import { describe, expect, it } from "vitest";
import { placePins, type PinSpot } from "./pins";
import type { Suggestion } from "./types";

const card = (n: number, ...targetIds: number[]): Suggestion => ({
  key: `k${String(n)}`,
  signature: "",
  kind: "dependency",
  n,
  targetIds,
  title: `t${String(n)}`,
  why: "",
  options: [],
});
const spots: Record<number, PinSpot> = {
  1: { x: 100, y: 50, w: 140, real: true, holder: "item:1" },
  2: { x: 300, y: 80, w: 140, real: false, holder: "feat:9" },
  3: { x: 300, y: 80, w: 140, real: false, holder: "feat:9" },
  4: { x: 500, y: 80, w: 140, real: false, holder: "epic:5" },
};
const spotOf = (id: number): PinSpot | undefined => spots[id];

describe("placePins", () => {
  it("puts a number on the corner of the first target on the board; the selected one is marked", () => {
    expect(placePins([card(1, 99, 1)], "k1", spotOf)).toEqual([
      {
        kind: "number",
        n: 1,
        key: "k1",
        x: 231,
        y: 41,
        selected: true,
        title: "Suggestion 1 · t1",
      },
    ]);
  });

  it("sets two on one card side by side, and none for a target that is not on the board", () => {
    const pins = placePins([card(1, 1), card(2, 1), card(3, 99)], undefined, spotOf);
    expect(pins.map((pin) => pin.x)).toEqual([231, 211]);
  });

  it("rolls up inside a holder: the number when alone, a light bulb with the count when several", () => {
    const pins = placePins([card(1, 2), card(2, 3), card(3, 4)], undefined, spotOf);
    expect(pins).toEqual([
      expect.objectContaining({ kind: "bulb", count: 2, keys: ["k1", "k2"] }),
      expect.objectContaining({ kind: "number", n: 3, key: "k3" }),
    ]);
  });
});
