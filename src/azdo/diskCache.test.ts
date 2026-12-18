import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { CacacheStore, cacheLimitBytes, entriesToPrune } from "./cacacheStore";
import { DiskCache, diskKey, type DiskEntry, type DiskStore } from "./diskCache";

class MemoryStore implements DiskStore {
  readonly map = new Map<string, DiskEntry>();
  failing = false;
  get(key: string) {
    if (this.failing) return Promise.reject(new Error("disk"));
    return Promise.resolve(this.map.get(key));
  }
  put(key: string, data: unknown, metadata: DiskEntry["metadata"]) {
    if (this.failing) return Promise.reject(new Error("disk"));
    this.map.set(key, { data, metadata });
    return Promise.resolve();
  }
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe("disk cache (006/FR-005)", () => {
  it("keeps a final answer and reads it from disk next time, counting the request saved", async () => {
    let hits = 0;
    const cache = new DiskCache(new MemoryStore(), () => hits++);
    let reads = 0;
    const read = {
      key: diskKey("Org", "P", "workItemUpdates", 12),
      accept: (m: DiskEntry["metadata"]) => m["rev"] === 3,
      read: () => Promise.resolve(++reads),
      keep: () => ({ rev: 3 }),
    };
    expect(await cache.readThrough(read)).toBe(1);
    await flush();
    expect(await cache.readThrough(read)).toBe(1);
    expect(reads).toBe(1);
    expect(hits).toBe(1);
  });

  it("a hit tells its kind and ids count, never the key's names (037/FR-013)", async () => {
    const seen: { ids: number; path: string }[] = [];
    const cache = new DiskCache(new MemoryStore(), (i) => seen.push(i));
    const read = {
      key: diskKey("Org", "P", "workItemUpdates", 12),
      accept: () => true,
      read: () => Promise.resolve(1),
      keep: () => ({ rev: 3 }),
    };
    await cache.readThrough(read);
    await flush();
    await cache.readThrough(read);
    expect(seen).toEqual([{ ids: 1, path: "workItemUpdates" }]);
  });

  it("does not keep an answer that may still change, nor use a kept one that is no longer good", async () => {
    const store = new MemoryStore();
    const cache = new DiskCache(store);
    await cache.readThrough({
      key: "k",
      accept: () => true,
      read: () => Promise.resolve("open"),
      keep: () => undefined,
    });
    await flush();
    expect(store.map.size).toBe(0);
    store.map.set("k2", { data: "old", metadata: { rev: 1 } });
    expect(
      await cache.readThrough({
        key: "k2",
        accept: (m) => m["rev"] === 2,
        read: () => Promise.resolve("new"),
        keep: () => ({ rev: 2 }),
      }),
    ).toBe("new");
  });

  it("a failing disk is a miss, never a failed read", async () => {
    const store = new MemoryStore();
    store.failing = true;
    const cache = new DiskCache(store);
    expect(
      await cache.readThrough({
        key: "k",
        accept: () => true,
        read: () => Promise.resolve(7),
        keep: () => ({}),
      }),
    ).toBe(7);
  });

  it("a batch reads only the ids not kept, and counts the requests saved", async () => {
    const store = new MemoryStore();
    let hits = 0;
    const cache = new DiskCache(store, () => hits++);
    const key = (id: number) => `v1:o:p:wi:${id}`;
    for (let id = 1; id <= 250; id++)
      if (id > 50) store.map.set(key(id), { data: id * 10, metadata: {} });
    const asked: number[][] = [];
    const out = await cache.readManyThrough({
      ids: Array.from({ length: 250 }, (_, i) => i + 1),
      key,
      perRequest: 200,
      read: (missing) => (
        asked.push(missing),
        Promise.resolve(new Map(missing.map((id) => [id, id * 10])))
      ),
      keep: () => ({}),
    });
    expect(asked).toEqual([Array.from({ length: 50 }, (_, i) => i + 1)]);
    expect(out.size).toBe(250);
    expect(hits).toBe(1); // 2 requests needed without the cache, 1 with it
  });

  it("without a store every read goes to the network", async () => {
    const cache = new DiskCache(undefined);
    expect(await cache.readKept({ key: "k", accept: () => true })).toBeUndefined();
  });
});

describe("cacache store", () => {
  const folder = mkdtempSync(join(tmpdir(), "ado-cache-"));
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  it("writes, reads, lists, prunes and clears", async () => {
    const store = new CacacheStore(folder);
    await store.put("v1:a", { x: 1 }, { rev: 1 });
    await store.put("v0:old", { x: 0 }, {});
    expect(await store.get("v1:a")).toEqual({ data: { x: 1 }, metadata: { rev: 1 } });
    await expect(store.get("v1:missing")).rejects.toThrow();
    expect((await store.info()).entries).toBe(2);
    await store.prune();
    expect((await store.info()).entries).toBe(1);
    await store.clear();
    expect((await store.info()).entries).toBe(0);
  });

  it("replace keeps one blob per key; put keeps every old one until prune", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ado-cache-"));
    const blobs = () =>
      readdirSync(join(dir, "content-v2"), { recursive: true, withFileTypes: true }).filter((d) =>
        d.isFile(),
      ).length;
    try {
      const store = new CacacheStore(dir);
      for (let i = 0; i < 3; i++) await store.replace("v1:copy", { savedAt: i }, {});
      expect(blobs()).toBe(1);
      expect((await store.get("v1:copy"))?.data).toEqual({ savedAt: 2 });
      for (let i = 0; i < 3; i++) await store.put("v1:other", { other: i }, {});
      expect(blobs()).toBe(4);
      await store.prune();
      expect(blobs()).toBe(2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("prunes older formats first, then the oldest above the limit; bounds the size setting", () => {
    const e = (key: string, size: number, time: number) => ({ key, size, time });
    expect(entriesToPrune([e("v0:x", 1, 0), e("v1:a", 60, 1), e("v1:b", 60, 2)], 100)).toEqual([
      "v0:x",
      "v1:a",
    ]);
    expect(cacheLimitBytes(5)).toBe(10 * 1024 * 1024);
    expect(cacheLimitBytes("x")).toBe(100 * 1024 * 1024);
  });
});
