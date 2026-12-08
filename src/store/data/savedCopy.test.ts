import { createTransaction } from "@tanstack/db";
import { beforeEach, describe, expect, it } from "vitest";
import { diskKey, type DiskEntry } from "../../azdo/diskCache";
import { SAVED_FORMAT } from "../../core/data/saved";
import type { WorkItemRow } from "../../core/data/types";
import { dataLayerFor, resetRegistry } from "./dataLayer";
import { SAVE_EVERY_MS, SavedCopyStore, type SavedStore } from "./savedCopy";

const ORG = "o";
const KEY = diskKey(ORG, "P", "copy", 0);

function memStore() {
  const map = new Map<string, DiskEntry>();
  const store: SavedStore & { map: typeof map; puts: number; unreadable: boolean } = {
    map,
    puts: 0,
    unreadable: false,
    async get(k) {
      if (store.unreadable) throw new Error("bad");
      return map.get(k);
    },
    async put(k, data, metadata) {
      store.puts++;
      map.set(k, { data: JSON.parse(JSON.stringify(data)), metadata });
    },
    async remove(k) {
      map.delete(k);
    },
  };
  return store;
}

const answer = (id: number, rev: number, readAt = 10) => ({
  answer: { id, rev, fields: { "System.Title": `t${id}` }, readAt, fieldsAsked: ["System.Title"] },
  project: "P",
});

function setup() {
  const store = memStore();
  let now = 1_000_000;
  const timers: { fn: () => void; ms: number }[] = [];
  const saved = new SavedCopyStore({
    store: () => store,
    layer: dataLayerFor,
    marks: () => ({ asOf: "2026-01-01T00:00:00Z", linksAsOf: "2026-01-02T00:00:00Z" }),
    now: () => now,
    setTimer: (fn, ms) => {
      const t = { fn, ms };
      timers.push(t);
      return t;
    },
    clearTimer: (t) => timers.splice(timers.indexOf(t as never), 1),
  });
  return { store, saved, timers, tick: (ms: number) => (now += ms) };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("SavedCopyStore", () => {
  beforeEach(() => resetRegistry());

  it("round trip: saved rows come back with rev, reads and relations, plus the watermarks", async () => {
    const a = setup();
    await a.saved.load(ORG, ["P"]);
    const c = dataLayerFor(ORG).collections;
    c.applyAnswers([
      {
        answer: { ...answer(1, 3).answer, relations: [{ rel: "R", url: "u" } as never] },
        project: "P",
      },
    ]);
    c.applyLinks([{ key: "l", source: 1, target: 2, type: "Related" }]);
    c.applyQueries([{ key: "q", project: "P", ids: [1], asOf: "2026-01-01T00:00:00Z" }]);
    await a.saved.flush();
    expect(a.store.map.has(KEY)).toBe(true);

    resetRegistry();
    const b = setup();
    b.store.map.set(KEY, a.store.map.get(KEY)!);
    const marks = await b.saved.load(ORG, ["P"]);
    const c2 = dataLayerFor(ORG).collections;
    const row = c2.workItems.get(`${ORG}:1`) as WorkItemRow;
    expect(row).toMatchObject({ rev: 3, fieldsRead: { "System.Title": 10 } });
    expect(row.relations).toHaveLength(1);
    expect(c2.links.has("l")).toBe(true);
    expect(c2.queries.get("q")?.ids).toEqual([1]);
    expect(marks.get("p")).toEqual({
      asOf: "2026-01-01T00:00:00Z",
      linksAsOf: "2026-01-02T00:00:00Z",
    });
  });

  it("loading a saved copy writes a step line with the items and the age (037/FR-013)", async () => {
    const a = setup();
    await a.saved.load(ORG, ["P"]);
    dataLayerFor(ORG).collections.applyAnswers([answer(1, 1), answer(2, 1)]);
    await a.saved.flush();
    resetRegistry();
    const lines: string[] = [];
    const b = new SavedCopyStore({
      store: () => a.store,
      layer: dataLayerFor,
      now: () => 1_000_000 + 3 * 60_000,
      log: { step: (text) => lines.push(text()) },
    });
    await b.load(ORG, ["P"]);
    expect(lines).toEqual(["saved copy loaded: 2 items, 3 min old"]);
  });

  it("saves after a change at most once a minute", async () => {
    const a = setup();
    await a.saved.load(ORG, ["P"]);
    const c = dataLayerFor(ORG).collections;
    c.applyAnswers([answer(1, 1)]);
    c.applyAnswers([answer(2, 1)]);
    expect(a.timers).toHaveLength(1); // one timer for both changes
    a.timers[0]!.fn();
    await tick();
    await tick();
    expect(a.store.puts).toBe(1);
    c.applyAnswers([answer(3, 1)]);
    expect(a.timers.at(-1)!.ms).toBe(SAVE_EVERY_MS); // the minute counts from the last save
  });

  it("never saves an optimistic overlay", async () => {
    const a = setup();
    await a.saved.load(ORG, ["P"]);
    const c = dataLayerFor(ORG).collections;
    c.applyAnswers([answer(1, 1)]);
    const tx = createTransaction({ autoCommit: false, mutationFn: async () => undefined });
    tx.mutate(() =>
      c.workItems.update(`${ORG}:1`, (d) => {
        d.fields["System.Title"] = "optimistic";
      }),
    );
    expect(c.workItems.get(`${ORG}:1`)!.fields["System.Title"]).toBe("optimistic");
    await a.saved.flush();
    const copy = a.store.map.get(KEY)!.data as { items: WorkItemRow[] };
    expect(copy.items[0]!.fields["System.Title"]).toBe("t1");
  });

  it("merges with another window's entry", async () => {
    const a = setup();
    await a.saved.load(ORG, ["P"]);
    a.store.map.set(KEY, {
      data: {
        format: SAVED_FORMAT,
        savedAt: 1_000_000,
        org: ORG,
        project: "P",
        items: [
          {
            key: `${ORG}:9`,
            id: 9,
            project: "P",
            rev: 4,
            fields: {},
            fieldsRead: {},
          },
        ],
        links: [],
        queries: [],
      },
      metadata: {},
    });
    dataLayerFor(ORG).collections.applyAnswers([answer(1, 1)]);
    await a.saved.flush();
    const copy = a.store.map.get(KEY)!.data as { items: WorkItemRow[] };
    expect(copy.items.map((r) => r.id).sort((x, y) => x - y)).toEqual([1, 9]);
  });

  it("clear deletes the entries and cancels pending saves", async () => {
    const a = setup();
    await a.saved.load(ORG, ["P"]);
    dataLayerFor(ORG).collections.applyAnswers([answer(1, 1)]);
    await a.saved.flush();
    expect(a.store.map.size).toBe(1);
    dataLayerFor(ORG).collections.applyAnswers([answer(2, 1)]);
    expect(a.timers).toHaveLength(1);
    await a.saved.clear();
    expect(a.timers).toHaveLength(0);
    expect(a.store.map.size).toBe(0);
    await a.saved.flush();
    expect(a.store.map.size).toBe(0);
  });

  it("an unreadable or unusable copy is a miss", async () => {
    const a = setup();
    a.store.unreadable = true;
    expect((await a.saved.load(ORG, ["P"])).size).toBe(0);
    a.store.unreadable = false;
    a.store.map.set(KEY, { data: { format: 99 }, metadata: {} });
    expect((await a.saved.load(ORG, ["P"])).size).toBe(0);
    expect(dataLayerFor(ORG).collections.workItems.size).toBe(0);
  });
});
