import { describe, expect, it } from "vitest";
import { clearPicks, groupOf, keepPicks, togglePick } from "./picks";

describe("togglePick", () => {
  it("adds a card, and takes it away when it was picked", () => {
    expect([...togglePick(new Set(), 1)]).toEqual([1]);
    expect([...togglePick(new Set([1, 2]), 2)]).toEqual([1]);
  });
  it("picks the card whose chain is shown with the first pick", () => {
    expect([...togglePick(new Set(), 2, 1)]).toEqual([1, 2]);
    expect([...togglePick(new Set([3]), 2, 1)]).toEqual([3, 2]);
    expect([...togglePick(new Set(), 1, 1)]).toEqual([1]);
  });
});

describe("keepPicks and clearPicks", () => {
  it("drops what left the plan and keeps the same set otherwise", () => {
    const picked = new Set([1, 2]);
    expect(keepPicks(picked, new Set([1, 2, 3]))).toBe(picked);
    expect([...keepPicks(picked, new Set([2]))]).toEqual([2]);
  });
  it("clears", () => expect(clearPicks().size).toBe(0));
});

describe("groupOf", () => {
  const movable = (id: number) => id !== 3;
  it("drags the movable picked ones, the pressed one first", () => {
    expect(groupOf(new Set([1, 2, 3]), 2, movable)).toEqual([2, 1]);
  });
  it("drags alone when not picked, alone, or nothing else can move", () => {
    expect(groupOf(new Set([1, 2]), 3, movable)).toBeUndefined();
    expect(groupOf(new Set([1]), 1, movable)).toBeUndefined();
    expect(groupOf(new Set([1, 3]), 1, movable)).toBeUndefined();
  });
});
