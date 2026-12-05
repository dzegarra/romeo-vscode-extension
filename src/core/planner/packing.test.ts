import { describe, expect, it } from "vitest";
import { overlaps, packRows } from "./packing";

const card = (name: string, from: number, to: number, h = 24) => ({ name, from, to, h });

describe("packRows (first fit by days)", () => {
  it("puts cards that share no day in one row", () => {
    const rows = packRows([card("a", 0, 14), card("b", 14, 28), card("c", 40, 50)]);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.items.map((c) => c.name)).toEqual(["a", "b", "c"]);
  });

  it("opens a new row for an overlap and reuses the first row that fits", () => {
    const rows = packRows([
      card("a", 0, 14),
      card("b", 7, 21),
      card("c", 14, 28),
      card("d", 21, 30),
    ]);
    expect(rows.map((r) => r.items.map((c) => c.name))).toEqual([
      ["a", "c"],
      ["b", "d"],
    ]);
  });

  it("a row is as tall as its tallest card", () => {
    const rows = packRows([card("a", 0, 14, 24), card("b", 14, 28, 80)]);
    expect(rows[0]?.h).toBe(80);
  });

  it("gives nothing for nothing", () => {
    expect(packRows([])).toEqual([]);
    expect(overlaps({ from: 0, to: 5 }, { from: 5, to: 9 })).toBe(false);
    expect(overlaps({ from: 0, to: 6 }, { from: 5, to: 9 })).toBe(true);
  });
});
