import { describe, expect, it } from "vitest";
import { tryLock } from "../../core/freshness/dirLock";
import { SharedFetch } from "../../core/freshness/sharedFetch";
import { SharedRecords } from "../../core/freshness/sharedRecord";
import { MemoryFs } from "../../core/freshness/testing/memoryFs";
import type { ChangedLink } from "../../azdo/endpoints/wit";
import { RequestLog } from "../../azdo/requestLog";
import { DataLayer } from "./dataLayer";
import { Reader } from "./reader";
import { ChangeFeed, FEED_KIND, type FeedDeps } from "./changeFeed";
import { readerOver } from "./readers";
import type { BatchItem } from "../../azdo/batch";

// The change feed (036/FR-009, FR-011): one query per project, the held changed rows read again,
// the held queries of a changed project due; one fetch for two windows.

function world() {
  const clock = { now: Date.parse("2026-12-07T10:00:00Z") };
  const rev = new Map<number, number>([
    [1, 1],
    [2, 1],
    [3, 1],
  ]);
  const changed = new Map<number, number>(); // id → tick of its last change
  let tick = 0;
  const log = { queries: [] as string[], reads: [] as { ids: number[]; shape: unknown }[] };
  const query: FeedDeps["query"] = async (_o, _p, wiql) => {
    log.queries.push(wiql);
    const since = Number(/>= 'T(\d+)'/.exec(wiql)![1]);
    const ids = [...changed].filter(([, t]) => t >= since).map(([id]) => id);
    return { ids, asOf: `T${++tick}` };
  };
  const read = async (_o: string, ids: readonly number[], shape: unknown): Promise<BatchItem[]> => {
    log.reads.push({ ids: [...ids], shape });
    return ids.map((id) => ({
      id,
      rev: rev.get(id)!,
      fields: { "System.TeamProject": "P", "System.Title": `t${rev.get(id)}` },
      ...("expand" in (shape as object) ? { relations: [] } : {}),
      url: "",
    }));
  };
  const edit = (id: number) => {
    rev.set(id, rev.get(id)! + 1);
    changed.set(id, tick);
  };
  return { clock, log, query, read, edit, tickNow: () => tick };
}

describe("ChangeFeed", () => {
  it("an idle cycle is 1 request; a change re-reads the held row and makes the project's queries due", async () => {
    const w = world();
    const reader = readerOver("o", w.read, () => 1);
    await reader.want([1, 2], ["System.Title"], { feature: "t" });
    reader.collections.applyQueries([{ key: "q", project: "P", ids: [1, 2], asOf: "T0" }]);
    const feed = new ChangeFeed(reader, { query: w.query });
    w.log.reads.length = 0;

    expect(await feed.cycle("fast")).toEqual([]);
    expect(w.log.queries).toHaveLength(1);
    expect(w.log.reads).toHaveLength(0);

    w.edit(2);
    w.edit(3); // not held: not read
    const due = await feed.cycle("fast");
    expect(due).toEqual(["q"]);
    expect(w.log.reads).toEqual([
      { ids: [2], shape: { fields: ["System.Title", "System.TeamProject"] } },
    ]);
    expect(reader.collections.workItems.get("o:2")?.rev).toBe(2);
  });

  it("a cycle writes one step line with the counts of items and links changed (037/FR-013)", async () => {
    const w = world();
    const log = new RequestLog();
    const lines: string[] = [];
    log.setStepWriter((l) => lines.push(l));
    const reader = new Reader(new DataLayer("o"), undefined as never, log, () => 1, w.read);
    await reader.want([1, 2], ["System.Title"], { feature: "t" });
    reader.collections.applyQueries([{ key: "q", project: "P", ids: [1, 2], asOf: "T0" }]);
    const feed = new ChangeFeed(reader, { query: w.query });
    await feed.cycle("fast");
    w.edit(2);
    await feed.cycle("fast");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("change check: 0 items changed, 0 links changed");
    expect(lines[1]).toContain("change check: 1 items changed, 0 links changed");
  });

  it("the first cycle starts from the newest held query's asOf, later ones from the answer's", async () => {
    const w = world();
    const reader = readerOver("o", w.read, () => 1);
    await reader.want([1], [], { feature: "t", relations: true });
    reader.collections.applyQueries([{ key: "q", project: "P", ids: [1], asOf: "T0" }]);
    const feed = new ChangeFeed(reader, { query: w.query });
    await feed.cycle("fast");
    await feed.cycle("fast");
    expect(w.log.queries[0]).toContain(">= 'T0'");
    expect(w.log.queries[1]).toContain(">= 'T1'");
  });

  it("a held row with relations is read again with its relations", async () => {
    const w = world();
    const reader = readerOver("o", w.read, () => 1);
    await reader.want([1], [], { feature: "t", relations: true });
    reader.collections.applyQueries([{ key: "q", project: "P", ids: [1], asOf: "T0" }]);
    const feed = new ChangeFeed(reader, { query: w.query });
    w.log.reads.length = 0;
    w.edit(1);
    await feed.cycle("fast");
    expect(w.log.reads).toEqual([{ ids: [1], shape: { expand: "relations" } }]);
  });

  it("the slow cycle makes every held query due, changed or not", async () => {
    const w = world();
    const reader = readerOver("o", w.read, () => 1);
    await reader.want([1], ["System.Title"], { feature: "t" });
    reader.collections.applyQueries([{ key: "q", project: "P", ids: [1], asOf: "T0" }]);
    const feed = new ChangeFeed(reader, { query: w.query });
    expect(await feed.cycle("slow")).toEqual(["q"]);
  });

  it("two windows cost one query per cycle; the second re-reads the held ids from the record", async () => {
    const w = world();
    const fs = new MemoryFs(() => w.clock.now);
    const shared = (id: string) => {
      const records = new SharedRecords(fs, "/s", id);
      const fetch = new SharedFetch({
        records,
        lock: (o, p, k) => tryLock(records.path.lock(o, p, k), { fs, now: () => w.clock.now }),
        now: () => w.clock.now,
        sleep: async (ms) => void (w.clock.now += ms),
      });
      return { fetch, intervals: () => ({ fastMs: 120_000, slowMs: 600_000 }) };
    };
    const window = async () => {
      const reader = readerOver("o", w.read, () => 1);
      await reader.want([2], ["System.Title"], { feature: "t" });
      reader.collections.applyQueries([{ key: "q", project: "P", ids: [2], asOf: "T0" }]);
      return {
        reader,
        feed: new ChangeFeed(reader, { query: w.query, shared: shared(Math.random().toString()) }),
      };
    };
    const a = await window();
    const b = await window();
    w.edit(2);
    expect(await a.feed.cycle("fast")).toEqual(["q"]);
    expect(await b.feed.cycle("fast")).toEqual(["q"]);
    expect(w.log.queries).toHaveLength(1);
    expect(b.reader.collections.workItems.get("o:2")?.rev).toBe(2);
    const rec = await new SharedRecords(fs, "/s", "x").read("o", "P", FEED_KIND);
    expect(rec?.asOf).toBe("T1");
  });

  it("links: read on the slow cycle and Refresh only, applied, held ends re-read, the mark moves", async () => {
    const w = world();
    const reader = readerOver("o", w.read, () => 1);
    await reader.want([1, 2], [], { feature: "t", relations: true });
    reader.collections.applyQueries([{ key: "q", project: "P", ids: [1, 2], asOf: "T0" }]);
    const asked: string[] = [];
    let reported: ChangedLink[] = [];
    const links = async (_o: string, _p: string, since: string) => {
      asked.push(since);
      return reported;
    };
    const feed = new ChangeFeed(reader, { query: w.query, links });
    await feed.cycle("fast");
    expect(asked).toEqual([]); // not on the fast cycle
    await feed.cycle("slow");
    expect(asked).toEqual([]); // the first look only sets the mark
    reported = [
      {
        sourceId: 1,
        targetId: 2,
        linkType: "System.LinkTypes.Related",
        isActive: true,
        changedDate: "T50",
      },
      {
        sourceId: 8,
        targetId: 9,
        linkType: "System.LinkTypes.Related",
        isActive: true,
        changedDate: "T60",
      },
    ];
    w.log.reads.length = 0;
    await feed.cycle("slow");
    expect(asked).toHaveLength(1);
    expect([...reader.collections.links.keys()]).toEqual(["o:1:System.LinkTypes.Related:2"]);
    expect(w.log.reads).toEqual([{ ids: [1, 2], shape: { expand: "relations" } }]);
    reported = [
      {
        sourceId: 1,
        targetId: 2,
        linkType: "System.LinkTypes.Related",
        isActive: false,
        changedDate: "T70",
      },
    ];
    await feed.cycle("slow", { force: true });
    expect(asked[1]).toBe("T60");
    expect(reader.collections.links.size).toBe(0);
    await feed.cycle("slow");
    expect(asked[2]).toBe("T70");
  });

  it("036/FR-015: seeded from the saved mark, the first check re-runs the held queries once, then settles", async () => {
    const w = world();
    const reader = readerOver("o", w.read, () => 1);
    await reader.want([1], ["System.Title"], { feature: "t" });
    reader.collections.applyQueries([{ key: "q", project: "P", ids: [1], asOf: "T0" }]);
    const reruns: string[][] = [];
    const feed = new ChangeFeed(reader, {
      query: w.query,
      rerun: async (_o, keys) => void reruns.push(keys),
    });
    const settled: string[] = [];
    feed.onSettled((p) => settled.push(p));
    feed.seed("P", { asOf: "T50" });
    expect(feed.settled("P")).toBe(false);
    expect(feed.watermarks("P").asOf).toBe("T50");
    await feed.firstCheck("P");
    expect(w.log.queries[0]).toContain(">= 'T50'");
    expect(reruns).toEqual([["q"]]);
    expect(feed.settled("P")).toBe(true);
    expect(settled).toEqual(["p"]);
    await feed.firstCheck("P"); // once
    expect(reruns).toHaveLength(1);
  });

  it("a project with no saved copy is settled; seeding does not replace a held mark", async () => {
    const w = world();
    const reader = readerOver("o", w.read, () => 1);
    const feed = new ChangeFeed(reader, { query: w.query });
    expect(feed.settled("P")).toBe(true);
    feed.seed("P", { asOf: "T5" });
    feed.seed("P", { asOf: "T9" });
    expect(feed.watermarks("P").asOf).toBe("T5");
  });

  it("every read waits for the gate (the saved copy loads first)", async () => {
    const w = world();
    const reader = readerOver("o", w.read, () => 1);
    let open!: () => void;
    reader.gate = new Promise<void>((r) => (open = r));
    let done = false;
    const p = reader.want([1], [], { feature: "t" }).then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(false);
    open();
    await p;
    expect(done).toBe(true);
  });
});
