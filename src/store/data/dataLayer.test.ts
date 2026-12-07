import { beforeEach, describe, expect, it } from "vitest";
import { clearAll, dataLayerFor, resetRegistry } from "./dataLayer";

const answer = (id: number, rev: number, fields: Record<string, unknown> = { a: 1 }) => ({
  answer: { id, rev, fields, readAt: 5, fieldsAsked: Object.keys(fields) },
  project: "P",
});

describe("data layer (036/FR-001, FR-004, FR-005, FR-017)", () => {
  beforeEach(resetRegistry);

  it("is one per organization", () => {
    expect(dataLayerFor("o1")).toBe(dataLayerFor("o1"));
    expect(dataLayerFor("o1")).not.toBe(dataLayerFor("o2"));
  });

  it("writes only rows that changed", () => {
    const c = dataLayerFor("o1").collections;
    expect(c.applyAnswers([answer(1, 2)])).toEqual([1]);
    expect(c.workItems.get("o1:1")?.rev).toBe(2);
    expect(c.applyAnswers([answer(1, 2)])).toEqual([]); // same rev, same fields
    expect(c.applyAnswers([answer(1, 1, { a: 9 })])).toEqual([]); // lower rev ignored
    expect(c.workItems.get("o1:1")?.fields).toEqual({ a: 1 });
    expect(c.applyAnswers([answer(1, 3, { a: 7 })])).toEqual([1]);
    expect(c.workItems.get("o1:1")?.fields).toEqual({ a: 7 });
  });

  it("deletes rows", () => {
    const c = dataLayerFor("o1").collections;
    c.applyAnswers([answer(1, 1), answer(2, 1)]);
    c.removeWorkItems([1, 9]);
    expect(c.workItems.size).toBe(1);
    c.applyLinks([{ key: "k", source: 2, target: 3, type: "t" }]);
    c.removeLinksOf([2]);
    expect(c.links.size).toBe(0);
  });

  it("clear empties the collections and the query client; clearAll reaches every org", async () => {
    const a = dataLayerFor("o1");
    const b = dataLayerFor("o2");
    for (const l of [a, b]) {
      l.collections.applyAnswers([answer(1, 1)]);
      l.collections.applyQueries([{ key: "q", ids: [1], asOf: "x" }]);
      await l.queryClient.fetchQuery({ queryKey: ["k"], queryFn: () => 1 });
    }
    a.clear();
    expect(a.collections.workItems.size).toBe(0);
    expect(a.collections.queries.size).toBe(0);
    expect(a.queryClient.getQueryData(["k"])).toBeUndefined();
    expect(b.collections.workItems.size).toBe(1);
    clearAll();
    expect(b.collections.workItems.size).toBe(0);
    expect(b.queryClient.getQueryData(["k"])).toBeUndefined();
  });
});
