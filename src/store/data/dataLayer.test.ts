import { beforeEach, describe, expect, it, vi } from "vitest";
import { DataLayer, UNUSED_TTL_MS, clearAll, dataLayerFor, resetRegistry } from "./dataLayer";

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
      l.collections.applyQueries([{ key: "q", project: "p", ids: [1], asOf: "x" }]);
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

  describe("unused rows (FR-006)", () => {
    const setup = () => {
      let t = 0;
      const layer = new DataLayer("o1", () => t);
      layer.collections.applyAnswers([answer(1, 1), answer(2, 1), answer(3, 1)]);
      layer.collections.applyLinks([{ key: "k", source: 2, target: 3, type: "t" }]);
      return { layer, at: (ms: number) => (t = ms) };
    };

    it("keeps rows an owner uses and drops the rest after 10 minutes", () => {
      const { layer, at } = setup();
      layer.use("view", [1]);
      layer.sweep(); // stamps the unused rows
      at(UNUSED_TTL_MS - 1);
      expect(layer.sweep()).toEqual([]);
      at(UNUSED_TTL_MS + 1);
      expect(layer.sweep().sort((a, b) => a - b)).toEqual([2, 3]);
      expect(layer.collections.workItems.has("o1:1")).toBe(true);
      expect(layer.collections.workItems.has("o1:2")).toBe(false);
      expect(layer.collections.links.size).toBe(0);
    });

    it("a released owner's rows start their 10 minutes then", () => {
      const { layer, at } = setup();
      layer.use("view", [1]);
      layer.sweep();
      at(UNUSED_TTL_MS * 2);
      layer.release("view");
      expect(layer.sweep().sort((a, b) => a - b)).toEqual([2, 3]);
      at(UNUSED_TTL_MS * 3);
      expect(layer.sweep()).toEqual([1]);
    });

    it("ids of a held query stay; touch starts the time again", () => {
      const { layer, at } = setup();
      layer.collections.applyQueries([{ key: "q", project: "p", ids: [2], asOf: "x" }]);
      layer.sweep();
      at(UNUSED_TTL_MS + 1);
      layer.touch([3]);
      expect(layer.sweep()).toEqual([1]);
      expect(layer.collections.workItems.has("o1:2")).toBe(true);
      expect(layer.collections.workItems.has("o1:3")).toBe(true);
    });

    it("clear still empties everything", () => {
      const { layer } = setup();
      layer.use("view", [1]);
      layer.clear();
      expect(layer.collections.workItems.size).toBe(0);
      expect(layer.sweep()).toEqual([]);
    });
  });
});

describe("rows outlive TanStack's garbage collection", () => {
  beforeEach(resetRegistry);

  it("keeps held rows with no subscriber after more than 5 minutes", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance", "Date"] });
    try {
      const c = dataLayerFor("o1").collections;
      c.applyAnswers([answer(1, 1)]);
      c.applyPullRequests([{ key: "o1:active:", value: { prs: [] } }]);
      await vi.advanceTimersByTimeAsync(6 * 60_000);
      expect(c.workItems.get("o1:1")?.rev).toBe(1);
      expect(c.pullRequests.get("o1:active:")).toBeDefined();
      // Later writes still land.
      c.applyPullRequests([{ key: "o1:active:", value: { prs: [1] } }]);
      expect(c.pullRequests.get("o1:active:")?.value).toEqual({ prs: [1] });
    } finally {
      vi.useRealTimers();
    }
  });
});
