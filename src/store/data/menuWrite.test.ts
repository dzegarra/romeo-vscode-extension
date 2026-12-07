import { describe, expect, it, vi } from "vitest";
import type { BatchItem } from "../../azdo/batch";
import { writeHeld } from "./menuWrite";
import { DataLayer } from "./dataLayer";
import { Reader } from "./reader";
import { writerOver } from "./readers";
import { CONFLICT_REASON } from "./writes";

const fresh: BatchItem = {
  id: 1,
  rev: 5,
  fields: { "System.Title": "Fix it", "System.State": "New", "System.TeamProject": "P" },
  url: "",
};
const toActive = [{ op: "replace", path: "/fields/System.State", value: "Active" }];

function setup(send: Parameters<typeof writerOver>[1]) {
  const reader = new Reader(
    new DataLayer("o"),
    undefined as never,
    { cacheHit: vi.fn() } as never,
    () => 1,
    async () => [fresh],
  );
  const notify = vi.fn();
  return { reader, notify, writer: writerOver(reader, send, notify) };
}

describe("sidebar state move through the writer", () => {
  it("a 412 rolls the state back, notifies and answers a conflict", async () => {
    const { reader, notify, writer } = setup(async () => {
      throw new Error(CONFLICT_REASON);
    });
    const r = await writeHeld(reader, writer, fresh, toActive, (d) => {
      d.fields["System.State"] = "Active";
    });
    expect(r).toEqual({ ok: false, error: { kind: "conflict" } });
    expect(reader.collections.workItems.get("o:1")?.fields["System.State"]).toBe("New");
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("#1 Fix it"));
  });

  it("an answered move sends test /rev first and holds the answer's rev", async () => {
    const send = vi.fn(async () => ({
      ...fresh,
      rev: 6,
      fields: { ...fresh.fields, "System.State": "Active" },
    }));
    const { reader, notify, writer } = setup(send);
    const r = await writeHeld(reader, writer, fresh, toActive);
    expect(r.ok).toBe(true);
    expect(send).toHaveBeenCalledWith(1, "P", [
      { op: "test", path: "/rev", value: 5 },
      ...toActive,
    ]);
    expect(reader.collections.workItems.get("o:1")?.rev).toBe(6);
    expect(notify).not.toHaveBeenCalled();
  });
});
