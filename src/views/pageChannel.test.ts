import { describe, expect, it, vi } from "vitest";
import {
  PageChannel,
  wantsPatches,
  type PageModelMessage,
  type PagePatchMessage,
} from "./pageChannel";
import { ViewMeasures } from "./viewMeasures";

function setup() {
  const state = { visible: true };
  const posts: PageModelMessage[] = [];
  const channel = new PageChannel({
    post: (m) => m.type === "model" && posts.push(m),
    isVisible: () => state.visible,
  });
  return { channel, state, posts };
}

describe("PageChannel", () => {
  it("numbers each model it sends", () => {
    const t = setup();
    t.channel.send({ a: 1 });
    t.channel.send({ a: 2 });
    expect(t.posts).toEqual([
      { type: "model", seq: 1, model: { a: 1 } },
      { type: "model", seq: 2, model: { a: 2 } },
    ]);
  });

  it("answers resync with the whole last model and a new seq", () => {
    const t = setup();
    t.channel.send("m1");
    t.channel.send("m2");
    expect(t.channel.intercept({ type: "resync", have: 1 })).toBe(true);
    expect(t.posts.at(-1)).toEqual({ type: "model", seq: 3, model: "m2" });
  });

  it("ignores other messages and answers nothing before a model exists", () => {
    const t = setup();
    expect(t.channel.intercept({ type: "other" })).toBe(false);
    expect(t.channel.intercept({ type: "resync" })).toBe(true);
    expect(t.posts).toEqual([]);
  });

  it("holds a model while hidden and sends the latest when shown", () => {
    const t = setup();
    t.state.visible = false;
    t.channel.send("m1");
    t.channel.send("m2");
    expect(t.posts).toEqual([]);
    expect(t.channel.intercept({ type: "resync" })).toBe(true);
    expect(t.posts).toEqual([]);
    t.state.visible = true;
    t.channel.shown();
    expect(t.posts).toEqual([{ type: "model", seq: 1, model: "m2" }]);
  });

  it("sends the whole model again for a page that came back", () => {
    const t = setup();
    t.channel.send("m1");
    t.channel.shown();
    expect(t.posts.map((p) => p.seq)).toEqual([1, 2]);
    expect(t.posts[1]?.model).toBe("m1");
  });

  it("forgets everything on reset", () => {
    const t = setup();
    t.channel.send("m1");
    t.channel.reset();
    t.channel.shown();
    expect(t.posts).toHaveLength(1);
    t.channel.send("m2");
    expect(t.posts.at(-1)).toEqual({ type: "model", seq: 1, model: "m2" });
  });
});

describe("PageChannel measures", () => {
  function measured() {
    const measures = new ViewMeasures();
    const posts: unknown[] = [];
    const channel = new PageChannel({
      post: (m) => posts.push(m),
      isVisible: () => true,
      measure: { view: "sidebar", measures },
    });
    return { measures, posts, channel };
  }

  it("counts messages, bytes, largest and build time while on", () => {
    const t = measured();
    t.measures.setOn(true);
    t.channel.send({ a: 1 }, 4);
    t.channel.send({ a: "xxxxxxxx" }, 8);
    const [row] = t.measures.snapshot();
    expect(row).toMatchObject({
      view: "sidebar",
      messages: 2,
      builds: 2,
      buildAvgMs: 6,
      buildMaxMs: 8,
    });
    expect(row!.bytes).toBe(
      JSON.stringify({ type: "model", seq: 1, model: { a: 1 } }).length +
        JSON.stringify({ type: "model", seq: 2, model: { a: "xxxxxxxx" } }).length,
    );
    expect(row!.largest).toBeGreaterThan(0);
  });

  it("counts nothing and does not stringify while off", () => {
    const t = measured();
    const spy = vi.spyOn(JSON, "stringify");
    t.channel.send({ a: 1 });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    expect(t.measures.snapshot()).toEqual([]);
  });

  it("tells the page when measuring changes and on shown", () => {
    const t = measured();
    t.measures.setOn(true);
    t.channel.shown();
    t.measures.setOn(false);
    expect(t.posts.filter((m) => (m as { type: string }).type === "measure")).toEqual([
      { type: "measure", on: true },
      { type: "measure", on: true },
      { type: "measure", on: false },
    ]);
  });

  it("takes renders from the page, keeping names and counts only", () => {
    const t = measured();
    t.measures.setOn(true);
    expect(t.channel.intercept({ type: "renders", counts: { Card: 3, Bad: "x" } })).toBe(true);
    expect(t.measures.snapshot()[0]!.renders).toEqual({ Card: 3 });
  });

  it("stops listening when disposed", () => {
    const t = measured();
    t.channel.dispose();
    t.measures.setOn(true);
    expect(t.posts).toEqual([]);
  });
});

describe("PageChannel patches", () => {
  const rows = (n: number, title = "t") =>
    Array.from({ length: n }, (_, i) => ({
      id: i + 1,
      title: i === 0 ? title : `row ${i}`,
      pad: "x".repeat(40),
    }));
  function patchSetup() {
    const posts: (PageModelMessage | PagePatchMessage)[] = [];
    const state = { visible: true };
    const channel = new PageChannel({
      post: (m) => m.type !== "measure" && posts.push(m),
      isVisible: () => state.visible,
      patches: true,
    });
    return { channel, posts, state };
  }

  it("sends the whole model first, then a patch against the last seq", () => {
    const t = patchSetup();
    t.channel.send({ rows: rows(10), n: 1 });
    t.channel.send({ rows: rows(10, "changed"), n: 1 });
    expect(t.posts[0]!.type).toBe("model");
    const p = t.posts[1] as PagePatchMessage;
    expect(p).toMatchObject({ type: "patch", seq: 2, base: 1 });
    expect(JSON.stringify(p).length).toBeLessThan(JSON.stringify(t.posts[0]).length / 3);
  });

  it("matches rows without id or key by index", () => {
    const t = patchSetup();
    const list = (v: string) =>
      Array.from({ length: 8 }, (_, i) => ({ name: i ? `n${i}` : v, pad: "x".repeat(40) }));
    t.channel.send({ list: list("a") });
    t.channel.send({ list: list("b") });
    expect(JSON.stringify(t.posts[1]).length).toBeLessThan(150);
  });

  it("posts nothing when the model did not change", () => {
    const t = patchSetup();
    t.channel.send({ rows: rows(10) });
    t.channel.send({ rows: rows(10) });
    expect(t.posts).toHaveLength(1);
  });

  it("sends the whole model when the delta is not smaller", () => {
    const t = patchSetup();
    t.channel.send({ a: 1 });
    t.channel.send({ b: "completely different" });
    expect(t.posts.map((m) => m.type)).toEqual(["model", "model"]);
  });

  it("sends the whole model on resync and when a hidden page comes back", () => {
    const t = patchSetup();
    t.channel.send({ rows: rows(10) });
    t.channel.send({ rows: rows(10, "b") });
    t.channel.intercept({ type: "resync", have: 1 });
    expect(t.posts.at(-1)).toMatchObject({ type: "model", seq: 3 });
    t.state.visible = false;
    t.channel.send({ rows: rows(10, "c") });
    t.state.visible = true;
    t.channel.shown();
    expect(t.posts.at(-1)).toMatchObject({ type: "model", seq: 4 });
    t.channel.send({ rows: rows(10, "d") });
    expect(t.posts.at(-1)).toMatchObject({ type: "patch", seq: 5, base: 4 });
  });
});

describe("wantsPatches", () => {
  it("picks a model over 20 KB or updates more often than once per poll", () => {
    expect(wantsPatches({ modelBytes: 68768, updatesPerPoll: 1 })).toBe(true);
    expect(wantsPatches({ modelBytes: 9405, updatesPerPoll: 1 })).toBe(false);
    expect(wantsPatches({ modelBytes: 20_000, updatesPerPoll: 1 })).toBe(false);
    expect(wantsPatches({ modelBytes: 1000, updatesPerPoll: 3 })).toBe(true);
  });
});
