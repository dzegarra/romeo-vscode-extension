import { describe, expect, it, vi } from "vitest";
import type { BatchItem } from "../azdo/batch";
import { LinkedItemsStore } from "./linkedItemsStore";

const batch = (id: number): BatchItem => ({
  id,
  rev: 1,
  url: "",
  fields: {
    "System.Title": `Item ${id}`,
    "System.WorkItemType": "Bug",
    "System.State": "Active",
    "System.IterationPath": "P\\Sprint 1",
  },
});

function storeOf(answer: (ids: readonly number[]) => BatchItem[] | Error) {
  const read = vi.fn(async (_org: string, ids: readonly number[]) => {
    const a = answer(ids);
    if (a instanceof Error) throw a;
    return a;
  });
  return { store: new LinkedItemsStore({ read }), read };
}

describe("the linked work items read up front (canvas v208)", () => {
  it("reads only the ids no card holds, in one batch, and makes no request when none is missing", async () => {
    const { store, read } = storeOf((ids) => ids.map(batch));
    await store.readUpFront("org", [24, 31, 33, 31], new Set([24]));
    expect(read).toHaveBeenCalledTimes(1);
    expect(read.mock.calls[0]![1]).toEqual([31, 33]);
    expect(store.value.get(31)).toMatchObject({ status: "read", title: "Item 31" });
    // Held, or read already: nothing more is asked.
    await store.readUpFront("org", [24, 31, 33], new Set([24]));
    await store.readUpFront("org", [24], new Set([24]));
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("an id the answer leaves out is unavailable for the session and is not read again", async () => {
    const { store, read } = storeOf((ids) => ids.filter((i) => i !== 31).map(batch));
    await store.readUpFront("org", [31, 33], new Set());
    expect(store.value.get(31)).toEqual({ status: "unavailable", id: 31 });
    await store.readOne("org", 31);
    await store.readUpFront("org", [31], new Set());
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("a failed read keeps nothing; the hover reads once, says it failed, and tries again on the next hover", async () => {
    let fail = true;
    const { store, read } = storeOf((ids) => (fail ? new Error("down") : ids.map(batch)));
    await store.readUpFront("org", [31], new Set());
    expect(store.value.has(31)).toBe(false);
    await store.readOne("org", 31);
    expect(store.value.get(31)).toEqual({ status: "failed", id: 31 });
    fail = false;
    await store.readOne("org", 31);
    expect(store.value.get(31)).toMatchObject({ status: "read" });
    await store.readOne("org", 31);
    expect(read).toHaveBeenCalledTimes(3);
  });

  it("the hover shows it as being read while the request runs", async () => {
    let release!: () => void;
    const read = vi.fn(
      (_o: string, ids: readonly number[]) =>
        new Promise<BatchItem[]>((resolve) => (release = () => resolve(ids.map(batch)))),
    );
    const store = new LinkedItemsStore({ read });
    const first = store.readOne("org", 31);
    expect(store.value.get(31)).toEqual({ status: "reading", id: 31 });
    // A second hover while it is read asks nothing.
    await store.readOne("org", 31);
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(1));
    release();
    await first;
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("another organization starts with nothing held", async () => {
    const { store, read } = storeOf((ids) => ids.map(batch));
    await store.readUpFront("a", [31], new Set());
    await store.readUpFront("b", [31], new Set());
    expect(read).toHaveBeenCalledTimes(2);
  });
});
