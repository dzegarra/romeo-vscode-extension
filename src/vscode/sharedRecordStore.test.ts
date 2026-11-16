import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PauseHolder } from "../core/freshness";
import { SharedRecordStore } from "./sharedRecordStore";

// Two windows on the real disk (a temp folder): the Node file system, the lock and the watchers.

const noGateway: PauseHolder = {
  throttledUntil: () => undefined,
  pauseUntil: () => undefined,
  onThrottleChange: () => () => undefined,
};

describe("SharedRecordStore on disk (006 T023, T024)", () => {
  let dir: string;
  const stores: SharedRecordStore[] = [];
  const open = () => {
    const s = new SharedRecordStore(dir, noGateway);
    stores.push(s);
    return s;
  };
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "ado-shared-"));
  });
  afterEach(async () => {
    for (const s of stores.splice(0)) s.dispose();
    await rm(dir, { recursive: true, force: true });
  });

  const req = (ids: number[]) => ({
    org: "Contoso",
    project: "Fabrikam",
    kind: "fast",
    intervalMs: 120_000,
    fetch: async () => ({ answer: { ids }, asOf: "2026-11-16T09:00:00Z" }),
  });

  it("one window fetches, the other uses its record and hears of it once", async () => {
    const a = open();
    const b = open();
    const news = vi.fn();
    const followed = b.follow({ org: "Contoso", project: "Fabrikam", kind: "fast" }, news);
    await new Promise((r) => setTimeout(r, 50)); // the watcher starts after its folder exists

    expect((await a.fetch.run(req([1]))).source).toBe("fetched");
    await vi.waitFor(() => expect(news).toHaveBeenCalledTimes(1), { timeout: 2000 });
    expect(news.mock.calls[0]?.[0]).toMatchObject({ answer: { ids: [1] } });
    expect(await b.fetch.run(req([2]))).toMatchObject({ source: "record", answer: { ids: [1] } });
    await new Promise((r) => setTimeout(r, 100));
    expect(news).toHaveBeenCalledTimes(1);
    followed.dispose();
  });

  it("Clear cache in one window removes the record; the other's watcher still works", async () => {
    const a = open();
    const b = open();
    const news = vi.fn();
    b.follow({ org: "Contoso", project: "Fabrikam", kind: "fast" }, news);
    await new Promise((r) => setTimeout(r, 50));
    await a.fetch.run(req([1]));
    await vi.waitFor(() => expect(news).toHaveBeenCalledTimes(1), { timeout: 2000 });
    await a.clear();
    expect(await b.records.read("Contoso", "Fabrikam", "fast")).toBeUndefined();
    await a.fetch.run(req([2]));
    await vi.waitFor(() => expect(news).toHaveBeenCalledTimes(2), { timeout: 2000 });
  });

  it("a folder that cannot be used: fetch alone, no error", async () => {
    const s = new SharedRecordStore(path.join(dir, "file-not-folder"), noGateway);
    stores.push(s);
    await import("node:fs/promises").then((f) =>
      f.writeFile(path.join(dir, "file-not-folder"), ""),
    );
    expect((await s.fetch.run(req([1]))).source).toBe("fetched");
  });
});
