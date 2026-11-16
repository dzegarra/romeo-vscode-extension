import { describe, expect, it } from "vitest";
import type { MyWorkList, WorkItemCard } from "./model";
import { afterList, changedIds, markAllSeen, markSeen } from "./seen";

const ME = "me-id";
const card = (id: number, rev: number, changedById = "someone"): WorkItemCard =>
  ({ id, rev, changedById }) as WorkItemCard;
const list = (...cards: WorkItemCard[]): MyWorkList =>
  ({
    groups: [{ cards: { open: cards, closed: [] }, other: { open: [], closed: [] } }],
  }) as unknown as MyWorkList;

describe("seen revisions (004 T024, FR-017; 006 FR-013)", () => {
  it("a first load records every item: no dots", () => {
    const l = list(card(1, 3), card(2, 7));
    const seen = afterList(l, {}, ME);
    expect(seen).toEqual({ "1": 3, "2": 7 });
    expect(changedIds(l, seen, ME).size).toBe(0);
  });

  it("a higher revision by someone else → dot; by me → no dot", () => {
    const seen = { "1": 3, "2": 7 };
    const l = list(card(1, 4, "someone"), card(2, 8, ME));
    expect([...changedIds(l, seen, ME)]).toEqual([1]);
  });

  it("my own change is recorded, so only a later change by someone else shows", () => {
    let seen = afterList(list(card(1, 4, ME)), { "1": 3 }, ME);
    expect(seen).toEqual({ "1": 4 });
    seen = afterList(list(card(1, 5)), seen, ME);
    expect([...changedIds(list(card(1, 5)), seen, ME)]).toEqual([1]);
  });

  it("a dot stays until the item is seen", () => {
    const l = list(card(1, 4));
    const seen = afterList(l, { "1": 3 }, ME);
    expect(changedIds(l, seen, ME).has(1)).toBe(true);
    expect(changedIds(l, markSeen(l, seen, 1), ME).has(1)).toBe(false);
  });

  it("Mark all as seen clears every dot", () => {
    const l = list(card(1, 4), card(2, 9));
    expect(changedIds(l, markAllSeen(l), ME).size).toBe(0);
  });

  it("entries of items no longer listed are pruned; nothing but id → revision is kept", () => {
    const seen = afterList(list(card(2, 1)), { "1": 3, "2": 1 }, ME);
    expect(seen).toEqual({ "2": 1 });
  });

  it("seeing an item already seen changes nothing (no write)", () => {
    const l = list(card(1, 3));
    const seen = { "1": 3 };
    expect(markSeen(l, seen, 1)).toBe(seen);
    expect(markSeen(l, seen, 99)).toBe(seen);
  });
});
