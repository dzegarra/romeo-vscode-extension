import { describe, expect, it } from "vitest";
import { barParts } from "./RunTimeBar.tsx";

const MINUTE = 60 * 1000;

describe("barParts", () => {
  it("draws the wait and the run on the shared scale", () => {
    expect(barParts(10 * MINUTE, 40 * MINUTE, 0, 100 * MINUTE)).toEqual({
      wait: 10,
      run: 40,
      rest: 0,
      cut: false,
    });
    // A run going: the usual time left is a part of its own.
    expect(barParts(0, 20 * MINUTE, 20 * MINUTE, 80 * MINUTE)).toEqual({
      wait: 0,
      run: 25,
      rest: 25,
      cut: false,
    });
  });

  it("cuts a wait longer than the scale, never the run", () => {
    const parts = barParts(180 * MINUTE, 50 * MINUTE, 0, 100 * MINUTE);
    expect(parts.cut).toBe(true);
    expect(parts.run).toBe(50);
    expect(parts.wait).toBe(50);
    // A run longer than the scale keeps a little of its wait, then the whole bar shrinks to fit.
    const long = barParts(30 * MINUTE, 200 * MINUTE, 0, 100 * MINUTE);
    expect(long.cut).toBe(true);
    expect(long.wait + long.run).toBeCloseTo(100);
  });
});
