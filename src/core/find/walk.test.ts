import { describe, expect, it } from "vitest";
import { countText, keepCurrent, orderTargets, stepMatch } from "./walk";

const at = (token: string, x: number, y: number) => ({ token, x, y, w: 10, h: 10 });

describe("walking the matches (042/FR-002)", () => {
  it("orders by lane, then left, then down, and takes a token once", () => {
    const lanes = [
      { y: 0, h: 100 },
      { y: 100, h: 100 },
    ];
    const targets = [at("d", 0, 110), at("c", 50, 10), at("b", 5, 60), at("a", 5, 20)];
    const ordered = orderTargets([...targets, at("a", 0, 150)], lanes);
    expect(ordered.map((t) => t.token)).toEqual(["a", "b", "c", "d"]);
  });

  it("keeps the current match only while it matches", () => {
    expect(keepCurrent("a", new Set(["a"]))).toBe("a");
    expect(keepCurrent("a", new Set(["b"]))).toBeUndefined();
  });

  it("steps around the ends, from the first or the last with none current", () => {
    const tokens = ["a", "b", "c"];
    expect(stepMatch(tokens, undefined, 1)).toBe("a");
    expect(stepMatch(tokens, undefined, -1)).toBe("c");
    expect(stepMatch(tokens, "c", 1)).toBe("a");
    expect(stepMatch(tokens, "a", -1)).toBe("c");
    expect(stepMatch(tokens, "gone", 1)).toBe("a");
    expect(stepMatch([], undefined, 1)).toBeUndefined();
  });

  it("writes the count", () => {
    expect(countText(3, 0, false)).toBe("3 matches");
    expect(countText(1, 0, false)).toBe("1 match");
    expect(countText(3, 2, false)).toBe("2 of 3");
    expect(countText(0, 0, false)).toBe("no match");
    expect(countText(0, 0, true)).toBe("not shown on this board");
    expect(countText(2, 0, true)).toBe("2 matches");
    expect(countText(3, 0, false, true)).toBe("3 similar");
    expect(countText(1, 0, false, true)).toBe("1 similar");
    expect(countText(3, 1, false, true)).toBe("1 of 3 similar");
    expect(countText(0, 0, false, true)).toBe("no match");
  });
});
