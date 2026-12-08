import { describe, expect, it } from "vitest";
import { currentCost, peakCost } from "./peak";
import {
  FILE_MAX_AGE_MS,
  HOUR_MS,
  MINUTE_MS,
  emptyTotals,
  isStale,
  mergeTotals,
  parseTotals,
  prune,
  record,
  sumRange,
  totalOf,
} from "./totals";

const T0 = 1_700_000_000_000 - (1_700_000_000_000 % HOUR_MS); // an hour boundary

describe("record and prune", () => {
  it("rolls a request into its minute and its hour", () => {
    const t = emptyTotals("org", "w1", T0);
    record(t, T0 + 5_000, "sprint", { sent: 1, cost: 2 });
    record(t, T0 + 50_000, "sprint", { sent: 1, failed: 1, cost: 1 });
    record(t, T0 + MINUTE_MS + 1, "sprint", { saved: 1 });
    expect(t.minutes[String(T0)]!.sprint).toEqual({ sent: 2, failed: 1, saved: 0, cost: 3 });
    expect(t.minutes[String(T0 + MINUTE_MS)]!.sprint!.saved).toBe(1);
    expect(t.hours[String(T0)]!.sprint).toEqual({ sent: 2, failed: 1, saved: 1, cost: 3 });
  });

  it("keeps the last 60 minutes and 168 hours", () => {
    const t = emptyTotals("org", "w1", T0);
    for (let i = 0; i < 200; i++) record(t, T0 - i * HOUR_MS, "f", { sent: 1 });
    for (let i = 0; i < 90; i++) record(t, T0 - i * MINUTE_MS, "f", { sent: 1 });
    const p = prune(t, T0);
    expect(Object.keys(p.hours)).toHaveLength(168);
    expect(Object.keys(p.minutes)).toHaveLength(60);
    expect(p.minutes[String(T0 - 59 * MINUTE_MS)]).toBeDefined();
    expect(p.minutes[String(T0 - 60 * MINUTE_MS)]).toBeUndefined();
  });

  it("marks a file stale after 7 days", () => {
    expect(isStale({ writtenAt: T0 }, T0 + FILE_MAX_AGE_MS)).toBe(false);
    expect(isStale({ writtenAt: T0 }, T0 + FILE_MAX_AGE_MS + 1)).toBe(true);
  });
});

describe("merge", () => {
  it("adds windows bucket by bucket and feature by feature", () => {
    const a = emptyTotals("org", "a", T0);
    const b = emptyTotals("org", "b", T0);
    record(a, T0, "x", { sent: 1, cost: 1 });
    record(b, T0, "x", { sent: 2, cost: 3 });
    record(b, T0, "y", { saved: 4 });
    const m = mergeTotals([a, b]);
    expect(m.minutes[String(T0)]!.x).toEqual({ sent: 3, failed: 0, saved: 0, cost: 4 });
    expect(m.minutes[String(T0)]!.y!.saved).toBe(4);
    // the inputs are untouched
    expect(a.minutes[String(T0)]!.x!.sent).toBe(1);
  });

  it("sums a range per feature", () => {
    const a = emptyTotals("org", "a", T0);
    record(a, T0, "x", { sent: 1 });
    record(a, T0 + MINUTE_MS, "x", { sent: 1 });
    record(a, T0 + 2 * MINUTE_MS, "x", { sent: 1 });
    const r = sumRange(a.minutes, T0, T0 + 2 * MINUTE_MS);
    expect(r.get("x")!.sent).toBe(2);
    expect(totalOf(r.values()).sent).toBe(2);
  });
});

describe("parseTotals", () => {
  it("accepts totals and refuses anything else", () => {
    const t = emptyTotals("org", "a", T0);
    record(t, T0, "x", { sent: 1 });
    expect(parseTotals(JSON.parse(JSON.stringify(t)))).toBeDefined();
    expect(parseTotals({ ...t, version: 2 })).toBeUndefined();
    expect(parseTotals({ ...t, minutes: { [T0]: { x: { sent: "1" } } } })).toBeUndefined();
    expect(parseTotals(null)).toBeUndefined();
  });
});

describe("costs per minute", () => {
  it("records only minutes with a cost, prunes after 7 days, merges and parses old files", () => {
    const a = emptyTotals("org", "a", T0);
    record(a, T0, "x", { sent: 1, cost: 1.5 });
    record(a, T0 + 1000, "y", { sent: 1, cost: 0.5 });
    record(a, T0 + MINUTE_MS, "x", { sent: 1 });
    expect(a.costs).toEqual({ [String(T0)]: 2 });
    const b = emptyTotals("org", "b", T0);
    record(b, T0, "x", { cost: 1 });
    expect(mergeTotals([a, b]).costs).toEqual({ [String(T0)]: 3 });
    expect(prune(a, T0 + FILE_MAX_AGE_MS - MINUTE_MS).costs).toEqual({ [String(T0)]: 2 });
    expect(prune(a, T0 + FILE_MAX_AGE_MS + 2 * MINUTE_MS).costs).toEqual({});
    const { costs: _c, ...old } = JSON.parse(JSON.stringify(a));
    expect(parseTotals(old)!.costs).toEqual({});
    expect(parseTotals({ ...old, costs: { x: 1 } })).toBeUndefined();
  });
});

describe("peak", () => {
  const cost = (t: ReturnType<typeof emptyTotals>, minute: number, c: number) =>
    record(t, T0 + minute * MINUTE_MS, "f", { cost: c });

  it("finds the highest cost in any 5 whole minutes", () => {
    const t = emptyTotals("org", "a", T0);
    cost(t, 0, 10);
    cost(t, 5, 4); // outside the first 5 minutes
    cost(t, 7, 6);
    cost(t, 9, 1);
    expect(peakCost(t.costs)).toEqual({ cost: 11, start: T0 + 5 * MINUTE_MS });
    cost(t, 4, 1);
    expect(peakCost(t.costs).cost).toBe(11); // minutes 0..4 hold 11, 5..9 hold 11: tie keeps the first
  });

  it("can start from a given minute", () => {
    const t = emptyTotals("org", "a", T0);
    cost(t, 0, 10);
    cost(t, 20, 3);
    expect(peakCost(t.costs, T0 + 10 * MINUTE_MS)).toEqual({ cost: 3, start: T0 + 20 * MINUTE_MS });
  });

  it("is zero without data and counts the current 5 minutes", () => {
    expect(peakCost({})).toEqual({ cost: 0, start: undefined });
    const t = emptyTotals("org", "a", T0);
    cost(t, 10, 2);
    cost(t, 6, 3);
    cost(t, 5, 100);
    expect(currentCost(t.costs, T0 + 10 * MINUTE_MS + 5)).toBe(5);
  });
});
