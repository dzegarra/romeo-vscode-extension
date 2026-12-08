import {
  createCollection,
  createLiveQueryCollection,
  createOptimisticAction,
  eq,
} from "@tanstack/db";
import { describe, expect, it } from "vitest";

type Row = { id: number; title: string; state: string };

function make() {
  let api:
    | {
        begin: () => void;
        write: (m: { type: "insert" | "update"; value: Row }) => void;
        commit: () => void;
      }
    | undefined;
  const collection = createCollection<Row, number>({
    id: `gate-${Math.random()}`,
    getKey: (r) => r.id,
    startSync: true,
    sync: {
      sync: (p) => {
        api = p;
        p.begin();
        p.write({ type: "insert", value: { id: 1, title: "one", state: "New" } });
        p.write({ type: "insert", value: { id: 2, title: "two", state: "Active" } });
        void p.commit();
        p.markReady();
      },
    },
  });
  return { collection, sync: () => api! };
}

describe("TanStack DB gate", () => {
  it("holds rows written through custom sync", async () => {
    const { collection } = make();
    await collection.preload();
    expect(collection.size).toBe(2);
    expect(collection.get(1)?.title).toBe("one");
  });

  it("a live query follows sync writes", async () => {
    const { collection, sync } = make();
    const active = createLiveQueryCollection((q) =>
      q.from({ w: collection }).where(({ w }) => eq(w.state, "Active")),
    );
    await active.preload();
    expect(active.size).toBe(1);
    sync().begin();
    sync().write({ type: "insert", value: { id: 3, title: "three", state: "Active" } });
    sync().commit();
    expect(active.size).toBe(2);
  });

  it("optimistic action applies, then the sync answer settles it", async () => {
    const { collection, sync } = make();
    await collection.preload();
    const rename = createOptimisticAction<string>({
      onMutate: (t) => {
        collection.update(1, (d) => {
          d.title = t;
        });
      },
      mutationFn: async (t) => {
        sync().begin();
        sync().write({ type: "update", value: { id: 1, title: t, state: "New" } });
        sync().commit();
      },
    });
    const tx = rename("renamed");
    expect(collection.get(1)?.title).toBe("renamed");
    await tx.when("settled");
    expect(collection.get(1)?.title).toBe("renamed");
  });

  it("rolls back when mutationFn throws", async () => {
    const { collection } = make();
    await collection.preload();
    const rename = createOptimisticAction<string>({
      onMutate: (t) => {
        collection.update(1, (d) => {
          d.title = t;
        });
      },
      mutationFn: async () => {
        throw new Error("PATCH failed");
      },
    });
    const tx = rename("bad");
    expect(collection.get(1)?.title).toBe("bad");
    await expect(tx.when("settled")).rejects.toThrow("PATCH failed");
    expect(collection.get(1)?.title).toBe("one");
  });
});
