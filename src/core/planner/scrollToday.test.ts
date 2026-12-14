import { describe, expect, it } from "vitest";
import { todayLeft } from "./scrollToday.ts";

const base = { from: 100, pxPerWeek: 70, labelW: 200, viewW: 600 };

describe("todayLeft (051/FR-007)", () => {
  it("centres today in the part right of the labels", () => {
    // today is 20 days in: x = 20.5 * 10 = 205; the visible part is 400 wide: 205 - 200
    expect(todayLeft({ ...base, today: 120, to: 300 })).toBe(5);
    expect(todayLeft({ ...base, today: 150, to: 300 })).toBe(505 - 200);
  });
  it("does not scroll before the start", () => {
    expect(todayLeft({ ...base, today: 99, to: 300 })).toBeUndefined();
  });
  it("does not scroll after the end", () => {
    expect(todayLeft({ ...base, today: 301, to: 300 })).toBeUndefined();
  });
  it("never scrolls to a negative position", () => {
    expect(todayLeft({ ...base, today: 100, to: 300 })).toBe(0);
  });
});
