import { describe, expect, it, vi } from "vitest";
import { tryLock } from "../core/freshness/dirLock";
import { SharedFetch } from "../core/freshness/sharedFetch";
import { SharedRecords } from "../core/freshness/sharedRecord";
import { MemoryFs } from "../core/freshness/testing/memoryFs";
import { card, cards, connection, me, ready, server } from "../../test/support/myWorkServer";
import { LIST_KINDS, type ListSnapshot } from "./listSnapshot";
import { MyWorkStore } from "./myWorkStore";

// Two windows of one project share the sprint list's reads (006 T026, FR-014..FR-017, SC-005):
// one fake server counts the requests of both, one in-memory disk holds the shared record.

const ROOT = "/storage/shared-fetch";
const FAST = 120_000;
const SLOW = 600_000;

function machine() {
  const srv = server();
  const clock = { now: Date.parse("2026-11-16T09:00:00Z") };
  const fs = new MemoryFs(() => clock.now);
  const window = (id: string, who = me) => {
    const records = new SharedRecords(fs, ROOT, id);
    const fetch = new SharedFetch({
      records,
      lock: (o, p, k) => tryLock(records.path.lock(o, p, k), { fs, now: () => clock.now }),
      now: () => clock.now,
      sleep: async (ms) => {
        clock.now += ms;
      },
    });
    const used = vi.fn();
    const store = new MyWorkStore(
      srv.windowDeps({
        now: () => clock.now,
        shared: { fetch, records, intervals: () => ({ fastMs: FAST, slowMs: SLOW }), onUsed: used },
      }),
    );
    return { store, records, used, who };
  };
  const requests = () => srv.log.queries.length + srv.log.batches.length;
  return { srv, clock, fs, window, requests };
}

describe("MyWorkStore shared between windows (006 T026)", () => {
  it("a cold start uses the list another window read less than 90% of a fast interval ago", async () => {
    const m = machine();
    const a = m.window("a");
    const b = m.window("b");
    const listA = ready(await a.store.refresh(connection(), me));
    const cost = m.requests();
    m.clock.now += FAST * 0.9 - 1;
    const listB = ready(await b.store.refresh(connection(), me));
    expect(m.requests()).toBe(cost);
    expect(b.used).toHaveBeenCalledTimes(1);
    expect(cards(listB.data.list).map((c) => c.id)).toEqual(
      cards(listA.data.list).map((c) => c.id),
    );
  });

  it("a window alone reads on every cycle: its own record is due one interval after it was due", async () => {
    // Found by 006 T027: the record is written when the read ends, so one timer period later it
    // was a little younger than the interval and the window skipped every other cycle.
    const m = machine();
    const a = m.window("a");
    await a.store.refresh(connection(), me);
    m.clock.now += FAST - 500; // the timer period, less the time the read took
    m.srv.reset();
    await a.store.cycle("fast");
    expect(m.srv.log.queries).toHaveLength(1);
  });

  it("one fast cycle for both windows per interval, with the other's change in it", async () => {
    const m = machine();
    const a = m.window("a");
    const b = m.window("b");
    const first = ready(await a.store.refresh(connection(), me));
    await b.store.refresh(connection(), me);
    const mine = cards(first.data.list).find((c) => !c.notAssignedToMe)!;
    m.clock.now += FAST;
    m.srv.reset();
    m.srv.edit(mine.id, (w) => (w.fields["System.Title"] = "Renamed in the web UI"));
    await a.store.cycle("fast");
    const s = await b.store.cycle("fast");
    expect(m.srv.log.queries).toHaveLength(2); // a's feed query and a's ids query; b used both records
    expect(card(s, mine.id)?.title).toBe("Renamed in the web UI");
  });

  it("the watermark comes from the record: the next window to fetch asks since its asOf", async () => {
    const m = machine();
    const a = m.window("a");
    const b = m.window("b");
    await a.store.refresh(connection(), me);
    await b.store.refresh(connection(), me);
    m.clock.now += FAST;
    const aAsOf = ready(await a.store.cycle("fast")).data.asOf;
    m.clock.now += FAST; // a is closed: b fetches now
    m.srv.reset();
    await b.store.cycle("fast");
    expect(m.srv.log.queries).toHaveLength(1);
    expect(m.srv.log.queries[0]!.wiql).toContain(`>= '${aAsOf}'`);
  });

  it("a slow cycle also stands for the fast one of the other window", async () => {
    const m = machine();
    const a = m.window("a");
    const b = m.window("b");
    await a.store.refresh(connection(), me);
    await b.store.refresh(connection(), me);
    m.clock.now += SLOW;
    await a.store.cycle("slow");
    m.srv.reset();
    await b.store.cycle("fast");
    await b.store.cycle("slow");
    expect(m.requests()).toBe(0);
  });

  it("Refresh reads, even right after another window", async () => {
    const m = machine();
    const a = m.window("a");
    const b = m.window("b");
    await a.store.refresh(connection(), me);
    m.srv.reset();
    await b.store.refresh(connection(), me, { force: true });
    expect(m.srv.log.queries).toHaveLength(1);
    expect(b.used).not.toHaveBeenCalled();
  });

  it("another user's record is not used", async () => {
    const m = machine();
    const a = m.window("a");
    const other = m.window("b", { ...me, id: "someone-else" });
    await a.store.refresh(connection(), me);
    m.srv.reset();
    await other.store.refresh(connection(), other.who);
    expect(m.srv.log.queries).toHaveLength(1);
  });

  it("a record older than this window's list changes nothing", async () => {
    const m = machine();
    const a = m.window("a");
    const b = m.window("b");
    const { org, project } = connection();
    await a.store.refresh(connection(), me);
    const older = (await a.records.read<ListSnapshot>(org, project, LIST_KINDS.fast))!;
    m.clock.now += 1;
    const own = ready(await b.store.refresh(connection(), me, { force: true }));
    // a's record, written before b's own read, is put back: still fresh, but older than b's list.
    await a.records.write({ ...older, kind: LIST_KINDS.fast });
    m.srv.reset();
    const s = ready(await b.store.cycle("fast"));
    expect(m.requests()).toBe(1); // b's own feed query: nothing changed, so no list read
    expect(s.data.asOf).toBe(own.data.asOf);
  });

  it("the watcher's news shows at once, once, and an old record is ignored (FR-017)", async () => {
    const m = machine();
    const a = m.window("a");
    const b = m.window("b");
    const first = ready(await a.store.refresh(connection(), me));
    await b.store.refresh(connection(), me);
    const mine = cards(first.data.list).find((c) => !c.notAssignedToMe)!;
    m.clock.now += FAST;
    m.srv.edit(mine.id, (w) => (w.fields["System.Title"] = "Seen through the watcher"));
    await a.store.cycle("fast");
    m.srv.reset();
    const record = (await b.records.read(connection().org, connection().project, LIST_KINDS.fast))!;
    const changes = vi.fn();
    b.store.onDidChange(changes);
    b.store.adopt(record);
    b.store.adopt(record);
    expect(changes).toHaveBeenCalledTimes(1);
    expect(card(b.store.state, mine.id)?.title).toBe("Seen through the watcher");
    expect(m.requests()).toBe(0);
  });

  it("the record keeps no rich text", async () => {
    const m = machine();
    const a = m.window("a");
    await a.store.refresh(connection(), me);
    const r = await a.records.read<ListSnapshot>(
      connection().org,
      connection().project,
      LIST_KINDS.fast,
    );
    expect(r?.answer.items.length).toBeGreaterThan(0);
    for (const w of r!.answer.items) {
      expect(w.fields).not.toHaveProperty("System.Description");
      expect(w.fields).not.toHaveProperty("System.History");
    }
  });
});
