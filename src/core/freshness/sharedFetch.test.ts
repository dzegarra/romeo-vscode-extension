import { describe, expect, it, vi } from "vitest";
import { tryLock } from "./dirLock";
import { SharedFetch, type FetchedAnswer } from "./sharedFetch";
import { SharedRecords } from "./sharedRecord";
import { MemoryFs } from "./testing/memoryFs";

const ROOT = "/storage/shared-fetch";
const T0 = Date.parse("2026-11-16T09:00:00Z");
const INTERVAL = 120_000;

type Answer = { ids: number[] };

/** Windows on one fake machine: one file system, one clock. */
function machine() {
  const clock = { now: T0 };
  const fs = new MemoryFs(() => clock.now);
  let onSleep: () => Promise<void> = async () => undefined;
  const window = (id: string) => {
    const records = new SharedRecords(fs, ROOT, id);
    const shared = new SharedFetch({
      records,
      lock: (org, project, kind) =>
        tryLock(records.path.lock(org, project, kind), { fs, now: () => clock.now }),
      now: () => clock.now,
      sleep: async (ms) => {
        clock.now += ms;
        await onSleep();
      },
      waitMs: 5_000,
      pollMs: 500,
    });
    return { records, shared };
  };
  return {
    clock,
    fs,
    window,
    whileWaiting: (f: () => Promise<void>) => {
      onSleep = f;
    },
  };
}

const req = (fetch: () => Promise<FetchedAnswer<Answer>>, over = {}) => ({
  org: "Contoso",
  project: "Fabrikam",
  kind: "fast",
  intervalMs: INTERVAL,
  fetch,
  ...over,
});

const answer =
  (ids: number[], asOf = "2026-11-16T08:59:59Z") =>
  async () => ({
    answer: { ids },
    asOf,
  });

describe("SharedFetch (006 FR-014, FR-015, FR-017)", () => {
  it("stale (no record) → fetch, write; the next window uses the record and sends nothing", async () => {
    const m = machine();
    const a = m.window("a");
    const b = m.window("b");
    const fetchA = vi.fn(answer([1, 2]));
    const got = await a.shared.run(req(fetchA));
    expect(got).toMatchObject({ source: "fetched", answer: { ids: [1, 2] } });
    expect(fetchA).toHaveBeenCalledTimes(1);

    m.clock.now += INTERVAL - 1;
    const fetchB = vi.fn(answer([9]));
    const used = await b.shared.run(req(fetchB));
    expect(fetchB).not.toHaveBeenCalled();
    expect(used).toEqual({
      source: "record",
      answer: { ids: [1, 2] },
      asOf: "2026-11-16T08:59:59Z",
      writtenAt: T0,
    });
  });

  it("a record one interval old is stale: fetch again", async () => {
    const m = machine();
    const a = m.window("a");
    await a.shared.run(req(answer([1])));
    m.clock.now += INTERVAL;
    const fetch = vi.fn(answer([2]));
    expect((await m.window("b").shared.run(req(fetch))).source).toBe("fetched");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("the lock is released after the fetch, also when the fetch fails", async () => {
    const m = machine();
    const a = m.window("a");
    await expect(
      a.shared.run(
        req(async () => {
          throw new Error("503");
        }),
      ),
    ).rejects.toThrow("503");
    expect([...m.fs.dirs.keys()].some((p) => p.endsWith(".lock"))).toBe(false);
    await a.shared.run(req(answer([1])));
    expect([...m.fs.dirs.keys()].some((p) => p.endsWith(".lock"))).toBe(false);
  });

  it("lock held → wait, then use the new record (one fetch for both)", async () => {
    const m = machine();
    const a = m.window("a");
    const b = m.window("b");
    let finish!: (v: FetchedAnswer<Answer>) => void;
    const fetchA = vi.fn(() => new Promise<FetchedAnswer<Answer>>((r) => (finish = r)));
    const runA = a.shared.run(req(fetchA));
    await vi.waitFor(() => expect(fetchA).toHaveBeenCalled());

    let sleeps = 0;
    m.whileWaiting(async () => {
      if (++sleeps === 2) {
        finish({ answer: { ids: [7] }, asOf: "2026-11-16T09:00:00Z" });
        await runA;
      }
    });
    const fetchB = vi.fn(answer([8]));
    const got = await b.shared.run(req(fetchB));
    expect(fetchB).not.toHaveBeenCalled();
    expect(got).toMatchObject({ source: "record", answer: { ids: [7] } });
  });

  it("lock held and no record after the wait → fetch alone", async () => {
    const m = machine();
    const b = m.window("b");
    // Another window holds a fresh lock and never writes.
    m.fs.dirs.set(b.records.path.lock("Contoso", "Fabrikam", "fast"), T0);
    const fetch = vi.fn(answer([3]));
    const got = await b.shared.run(req(fetch));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(got.source).toBe("fetched");
    expect(m.clock.now - T0).toBe(5_000);
  });

  it("a lock of a crashed window expires: no wait", async () => {
    const m = machine();
    const b = m.window("b");
    m.fs.dirs.set(b.records.path.lock("Contoso", "Fabrikam", "fast"), T0 - 60_000);
    const fetch = vi.fn(answer([3]));
    await b.shared.run(req(fetch));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(m.clock.now).toBe(T0);
  });

  it("a record written while this window took the lock is used", async () => {
    const m = machine();
    const a = m.window("a");
    const b = m.window("b");
    const fetchB = vi.fn(answer([2]));
    const shared = new SharedFetch({
      records: b.records,
      lock: async (org, project, kind) => {
        // Window a writes between b's first look and b's lock.
        await a.shared.run(req(answer([1])));
        return tryLock(b.records.path.lock(org, project, kind), {
          fs: m.fs,
          now: () => m.clock.now,
        });
      },
      now: () => m.clock.now,
      sleep: async () => undefined,
    });
    const got = await shared.run(req(fetchB));
    expect(fetchB).not.toHaveBeenCalled();
    expect(got.answer).toEqual({ ids: [1] });
  });

  it("no shared folder: fetch alone, never an error", async () => {
    const m = machine();
    const a = m.window("a");
    m.fs.failNext("readFile");
    m.fs.failNext("mkdir");
    m.fs.failNext("mkdirp");
    const fetch = vi.fn(answer([1]));
    const got = await a.shared.run(req(fetch));
    expect(got).toMatchObject({ source: "fetched", answer: { ids: [1] } });
  });

  it("a failing lock: fetch alone", async () => {
    const m = machine();
    const a = m.window("a");
    const shared = new SharedFetch({
      records: a.records,
      lock: async () => {
        throw new Error("EPERM");
      },
      now: () => m.clock.now,
      sleep: async () => undefined,
    });
    const fetch = vi.fn(answer([1]));
    expect((await shared.run(req(fetch))).source).toBe("fetched");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("a damaged record: fetch alone and replace it", async () => {
    const m = machine();
    const a = m.window("a");
    m.fs.files.set(a.records.path.record("Contoso", "Fabrikam", "fast"), "{oops");
    const fetch = vi.fn(answer([1]));
    await a.shared.run(req(fetch));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect((await a.records.read("Contoso", "Fabrikam", "fast"))?.answer).toEqual({ ids: [1] });
  });

  it("Refresh ignores the record's age", async () => {
    const m = machine();
    const a = m.window("a");
    await a.shared.run(req(answer([1])));
    const fetch = vi.fn(answer([2]));
    const got = await m.window("b").shared.run(req(fetch, { force: true }));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(got.answer).toEqual({ ids: [2] });
    expect((await a.records.read("Contoso", "Fabrikam", "fast"))?.answer).toEqual({ ids: [2] });
  });

  it("Refresh does not wait for a window that holds the lock", async () => {
    const m = machine();
    const b = m.window("b");
    m.fs.dirs.set(b.records.path.lock("Contoso", "Fabrikam", "fast"), T0);
    const fetch = vi.fn(answer([2]));
    await b.shared.run(req(fetch, { force: true }));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(m.clock.now).toBe(T0);
  });
});
