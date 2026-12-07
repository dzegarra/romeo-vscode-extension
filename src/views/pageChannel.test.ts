import { describe, expect, it, vi } from "vitest";
import { PageChannel, type PageModelMessage } from "./pageChannel";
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
