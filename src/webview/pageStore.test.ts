import { describe, expect, it, vi } from "vitest";
import { createPageStore, RenderCount } from "./pageStore.ts";
import { isPageModelMessage, isPageResyncMessage } from "./protocol.ts";

interface M {
  a: { n: number };
  list: { id: number; title?: string }[];
}

const setup = () => {
  const post = vi.fn();
  return { post, page: createPageStore<M>(post) };
};

describe("pageStore", () => {
  it("takes a model and its seq", () => {
    const { page, post } = setup();
    expect(page.receive({ type: "model", seq: 1, model: { a: { n: 1 }, list: [] } })).toBe(true);
    expect(page.store.getState()).toEqual({ model: { a: { n: 1 }, list: [] }, seq: 1 });
    expect(post).not.toHaveBeenCalled();
  });

  it("keeps the identity of unchanged parts", () => {
    const { page } = setup();
    page.receive({ type: "model", seq: 1, model: { a: { n: 1 }, list: [{ id: 1 }] } });
    const first = page.store.getState().model!;
    page.receive({ type: "model", seq: 2, model: { a: { n: 2 }, list: [{ id: 1 }] } });
    const second = page.store.getState().model!;
    expect(second.a).not.toBe(first.a);
    expect(second.list).toBe(first.list);
    page.receive({ type: "model", seq: 3, model: { a: { n: 2 }, list: [{ id: 1 }] } });
    expect(page.store.getState().model).toBe(second);
  });

  it("takes a whole model after a gap, without a resync", () => {
    const { page, post } = setup();
    page.receive({ type: "model", seq: 1, model: { a: { n: 1 }, list: [] } });
    page.receive({ type: "model", seq: 5, model: { a: { n: 9 }, list: [] } });
    expect(page.store.getState().seq).toBe(5);
    expect(page.store.getState().model!.a.n).toBe(9);
    expect(post).not.toHaveBeenCalled();
  });

  it("returns false for messages that are not page messages", () => {
    const { page, post } = setup();
    expect(page.receive({ type: "reveal", id: 1 })).toBe(false);
    expect(page.receive(null)).toBe(false);
    expect(post).not.toHaveBeenCalled();
  });

  it("posts resync for a patch, with what it has", () => {
    const { page, post } = setup();
    page.receive({ type: "patch", seq: 1, base: 0, delta: {} });
    expect(post).toHaveBeenLastCalledWith({ type: "resync" });
    page.receive({ type: "model", seq: 2, model: { a: { n: 1 }, list: [] } });
    page.receive({ type: "patch", seq: 3, base: 1, delta: {} });
    expect(post).toHaveBeenLastCalledWith({ type: "resync", have: 2 });
  });

  it("posts resync for a garbled page message and keeps its state", () => {
    const { page, post } = setup();
    page.receive({ type: "model", seq: 1, model: { a: { n: 1 }, list: [] } });
    expect(page.receive({ type: "model", seq: "x" })).toBe(true);
    expect(post).toHaveBeenCalledWith({ type: "resync", have: 1 });
    expect(page.store.getState().seq).toBe(1);
  });
});

describe("page message guards", () => {
  it("checks model, patch and resync shapes", () => {
    expect(isPageModelMessage({ type: "model", seq: 0, model: 1 })).toBe(true);
    expect(isPageModelMessage({ type: "model", seq: -1, model: 1 })).toBe(false);
    expect(isPageModelMessage({ type: "patch", seq: 2, base: 1, delta: {} })).toBe(true);
    expect(isPageModelMessage({ type: "patch", seq: 2, delta: {} })).toBe(false);
    expect(isPageResyncMessage({ type: "resync" })).toBe(true);
    expect(isPageResyncMessage({ type: "resync", have: 3 })).toBe(true);
    expect(isPageResyncMessage({ type: "resync", have: "3" })).toBe(false);
  });
});

describe("render counts", () => {
  it("counts renders by id and posts them every 10 s while measuring", () => {
    vi.useFakeTimers();
    const { page, post } = setup();
    const onRender = (id: string) => {
      const el = RenderCount({ id }) as { props: { onRender: (id: string) => void } };
      el.props.onRender(id);
    };
    onRender("Card"); // not measuring: not counted
    page.receive({ type: "measure", on: true });
    onRender("Card");
    onRender("Card");
    onRender("List");
    vi.advanceTimersByTime(10_000);
    expect(post).toHaveBeenCalledWith({ type: "renders", counts: { Card: 2, List: 1 } });
    post.mockClear();
    vi.advanceTimersByTime(10_000); // nothing new: nothing posted
    expect(post).not.toHaveBeenCalled();
    onRender("Card");
    page.receive({ type: "measure", on: false });
    vi.advanceTimersByTime(20_000);
    expect(post).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  describe("patches", () => {
    const rows = (title: string) => [
      { id: 1, title },
      { id: 2, title: "two" },
      { id: 3, title: "three" },
    ];
    const model = (title: string) => ({ a: { n: 1 }, list: rows(title) });

    it("round-trips: the patched model equals the whole one", async () => {
      const { diff } = await import("jsondiffpatch");
      const { page, post } = setup();
      page.receive({ type: "model", seq: 1, model: model("a") });
      const next = { a: { n: 1 }, list: rows("b").slice(0, 2) };
      page.receive({ type: "patch", seq: 2, base: 1, delta: diff(model("a"), next) });
      expect(page.store.getState().model).toEqual(next);
      expect(page.store.getState().seq).toBe(2);
      expect(post).not.toHaveBeenCalled();
    });

    it("keeps the identity of untouched rows", async () => {
      const { diff } = await import("jsondiffpatch");
      const { page } = setup();
      page.receive({ type: "model", seq: 1, model: model("a") });
      const first = page.store.getState().model!;
      page.receive({
        type: "patch",
        seq: 2,
        base: 1,
        delta: diff(model("a"), model("b")),
      });
      const second = page.store.getState().model!;
      expect(second.list[0]!.title).toBe("b");
      expect(second.list[1]).toBe(first.list[1]);
      expect(second.a).toBe(first.a);
    });

    it("posts resync when base is not the held seq or there is no model", () => {
      const { page, post } = setup();
      page.receive({ type: "patch", seq: 2, base: 1, delta: {} });
      expect(post).toHaveBeenLastCalledWith({ type: "resync" });
      page.receive({ type: "model", seq: 1, model: model("a") });
      page.receive({ type: "patch", seq: 5, base: 4, delta: {} });
      expect(post).toHaveBeenLastCalledWith({ type: "resync", have: 1 });
      expect(page.store.getState().seq).toBe(1);
    });
  });
});
