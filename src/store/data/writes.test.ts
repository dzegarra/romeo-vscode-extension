import { describe, expect, it, vi } from "vitest";
import type { BatchItem } from "../../azdo/batch";
import { DataLayer } from "./dataLayer";
import { createWriter, type PatchOp } from "./writes";

function setup(send: (id: number, project: string, ops: readonly PatchOp[]) => Promise<BatchItem>) {
  const layer = new DataLayer("o");
  layer.collections.applyAnswers([
    {
      answer: {
        id: 1,
        rev: 5,
        fields: { "System.Title": "Fix it", "System.State": "New" },
        readAt: 1,
        fieldsAsked: ["System.Title", "System.State"],
      },
      project: "P",
    },
  ]);
  const notify = vi.fn();
  const want = vi.fn(async () => {});
  const onAnswered = vi.fn();
  const writer = createWriter(layer, { send, notify, reader: { want }, onAnswered });
  return { layer, notify, want, onAnswered, writer };
}

const item = (rev: number, state: string): BatchItem => ({
  id: 1,
  rev,
  fields: { "System.Title": "Fix it", "System.State": state },
  url: "",
});
const setState = (state: string) => ({
  ops: [{ op: "replace", path: "/fields/System.State", value: state }],
  optimistic: (d: { fields: Record<string, unknown> }) => {
    d.fields["System.State"] = state;
  },
});

describe("writes", () => {
  it("applies at once, sends test /rev and takes the answer's rev", async () => {
    const sent: (readonly PatchOp[])[] = [];
    const { layer, writer, onAnswered } = setup(async (_i, _p, ops) => {
      sent.push(ops);
      return item(6, "Active");
    });
    const p = writer.write({ id: 1, ...setState("Active") });
    expect(layer.collections.workItems.get("o:1")?.fields["System.State"]).toBe("Active");
    const r = await p;
    expect(r.ok).toBe(true);
    expect(sent[0]![0]).toEqual({ op: "test", path: "/rev", value: 5 });
    expect(layer.collections.workItems.get("o:1")?.rev).toBe(6);
    expect(onAnswered).toHaveBeenCalledWith(expect.objectContaining({ rev: 6 }));
  });

  it("a refusal undoes the change, notifies and reads the item again", async () => {
    const { layer, writer, notify, want, onAnswered } = setup(async () => {
      throw new Error("the item changed meanwhile");
    });
    const p = writer.write({ id: 1, ...setState("Active") });
    expect(layer.collections.workItems.get("o:1")?.fields["System.State"]).toBe("Active");
    const r = await p;
    expect(r).toEqual({ ok: false, reason: "the item changed meanwhile" });
    expect(layer.collections.workItems.get("o:1")?.fields["System.State"]).toBe("New");
    expect(layer.collections.workItems.get("o:1")?.rev).toBe(5);
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("#1 Fix it"));
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("changed meanwhile"));
    expect(want).toHaveBeenCalledWith(
      [1],
      expect.any(Array),
      expect.objectContaining({ force: true }),
    );
    expect(onAnswered).not.toHaveBeenCalled();
  });

  it("two writes in a row: the second waits and uses the first answer's rev", async () => {
    const revs: unknown[] = [];
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let n = 0;
    const { layer, writer } = setup(async (_i, _p, ops) => {
      revs.push((ops[0] as PatchOp).value);
      if (++n === 1) await gate;
      return item(5 + n, "S" + n);
    });
    const a = writer.write({ id: 1, ...setState("S1") });
    const b = writer.write({ id: 1, ...setState("S2") });
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
    expect(revs).toEqual([5]);
    release();
    await Promise.all([a, b]);
    expect(revs).toEqual([5, 6]);
    expect(layer.collections.workItems.get("o:1")?.rev).toBe(7);
  });

  it("a failed write does not block the next one", async () => {
    let n = 0;
    const { writer } = setup(async () => {
      if (++n === 1) throw new Error("no");
      return item(6, "Done");
    });
    const a = writer.write({ id: 1, ...setState("X") });
    const b = writer.write({ id: 1, ...setState("Done") });
    expect((await a).ok).toBe(false);
    expect((await b).ok).toBe(true);
  });

  it("a link-only write keeps the rev and keeps the fields", async () => {
    const send = vi.fn(async () => item(5, "New"));
    const { layer, writer } = setup(send);
    const r = await writer.write({
      id: 1,
      ops: [{ op: "add", path: "/relations/-", value: { rel: "x", url: "u" } }],
    });
    expect(r.ok).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
    expect(layer.collections.workItems.get("o:1")?.rev).toBe(5);
  });
});
