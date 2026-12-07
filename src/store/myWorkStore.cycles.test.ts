import { describe, expect, it } from "vitest";
import { SeenStore } from "./seenStore";
import {
  card,
  cards,
  connection,
  loaded,
  me,
  ready,
  server,
} from "../../test/support/myWorkServer";

// The fast and slow cycles of 006 (T010, T011, FR-007..FR-009) on the recorded Agile project.

const since = (wiql: string): string => /ChangedDate\] >= '([^']+)'/.exec(wiql)![1]!;

describe("MyWorkStore cycles (006 T010, T011)", () => {
  it("does nothing before a first list", async () => {
    const srv = server();
    expect((await srv.store.cycle("fast")).kind).toBe("idle");
    expect((await srv.store.cycle("slow")).kind).toBe("idle");
    expect(srv.log.queries).toHaveLength(0);
  });

  it("an idle fast cycle costs 1 request: the changed-since query, with timePrecision (FR-008)", async () => {
    const { store, log, first } = await loaded();
    await store.cycle("fast");
    expect(log.batches).toHaveLength(0);
    expect(log.queries).toHaveLength(1);
    expect(log.queries[0]!.wiql).toContain(`[System.ChangedDate] >= '${first.data.asOf}'`);
    expect(log.queries[0]!.timePrecision).toBe(true);
  });

  it("the next changed-since starts from the previous answer: the mark only moves forward (T007)", async () => {
    const { store, log } = await loaded();
    await store.cycle("fast");
    await store.cycle("fast");
    expect(log.queries).toHaveLength(2);
    expect(since(log.queries[1]!.wiql) > since(log.queries[0]!.wiql)).toBe(true);
  });

  it("a change by someone else reaches the card with the feed query, the list's ids query and 1 batch of that item", async () => {
    const { store, log, edit, mineCard } = await loaded();
    edit(mineCard.id, (w) => (w.fields["System.Title"] = "Renamed in the web UI"));
    const s = await store.cycle("fast");
    expect(card(s, mineCard.id)?.title).toBe("Renamed in the web UI");
    expect(log.queries).toHaveLength(2);
    expect(log.batches).toEqual([{ ids: [mineCard.id], shape: { expand: "relations" } }]);
  });

  it("someone else's change found by a fast cycle gets the dot, at no extra request (006 T018)", async () => {
    const { store, log, edit, mineCard } = await loaded();
    const data = new Map<string, unknown>();
    const seen = new SeenStore({
      myWork: store,
      storage: {
        get: <T>(k: string) => data.get(k) as T,
        update: async (k, v) => void data.set(k, v),
      },
    });
    expect(seen.changed.size).toBe(0); // first list: everything recorded as seen
    edit(mineCard.id, (w) => {
      w.fields["System.State"] = "Active";
      w.fields["System.ChangedBy"] = { id: "someone-else", displayName: "B" };
    });
    await store.cycle("fast");
    expect([...seen.changed]).toEqual([mineCard.id]);
    expect(log.queries).toHaveLength(2);
    expect(log.batches).toHaveLength(1);
    // Only id → revision is kept (FR-013).
    const kept = [...data.values()][0] as Record<string, unknown>;
    expect(Object.values(kept).every((v) => typeof v === "number")).toBe(true);
  });

  it("a fast cycle keeps the rest of the list as it was", async () => {
    const { store, first, edit, mineCard } = await loaded();
    edit(mineCard.id, (w) => (w.fields["System.Title"] = "x"));
    const s = ready(await store.cycle("fast"));
    expect(cards(s.data.list).map((c) => c.id)).toEqual(cards(first.data.list).map((c) => c.id));
  });

  it("a reassigned item stays until the slow cycle, which removes it (API-DEL-3, FR-007)", async () => {
    const { store, edit, mineCard } = await loaded();
    edit(
      mineCard.id,
      (w) => (w.fields["System.AssignedTo"] = { id: "someone-else", displayName: "B" }),
    );
    expect(card(await store.cycle("fast"), mineCard.id)).toBeDefined();
    const s = await store.cycle("slow");
    expect(card(s, mineCard.id)?.notAssignedToMe ?? true).toBe(true);
  });

  it("a deleted item leaves on the slow cycle (API-DEL-1)", async () => {
    const { store, items, mineCard } = await loaded();
    items.delete(mineCard.id);
    expect(card(await store.cycle("fast"), mineCard.id)).toBeDefined();
    expect(card(await store.cycle("slow"), mineCard.id)).toBeUndefined();
  });

  it("a change without a new revision (link, tag rename) is not found by either cycle: links come with the link feed (036 T010)", async () => {
    const { store, silent, mineCard } = await loaded();
    silent(mineCard.id, (w) => (w.fields["System.Title"] = "Changed without a revision"));
    expect(card(await store.cycle("fast"), mineCard.id)?.title).not.toBe(
      "Changed without a revision",
    );
    expect(card(await store.cycle("slow"), mineCard.id)?.title).not.toBe(
      "Changed without a revision",
    );
  });

  it("the slow cycle: the feed query and the full ids query; held items are not read again", async () => {
    const { store, log, first } = await loaded();
    const s = ready(await store.cycle("slow"));
    expect(log.queries).toHaveLength(2);
    expect(log.queries.filter((q) => !q.wiql.includes("ChangedDate"))).toHaveLength(1);
    expect(log.batches).toHaveLength(0);
    expect(cards(s.data.list).map((c) => c.id)).toEqual(cards(first.data.list).map((c) => c.id));
  });

  it("a failed cycle keeps the list, marked stale; the next one clears it (006 story 2)", async () => {
    const { store, failNext } = await loaded();
    failNext();
    expect(ready(await store.cycle("fast")).stale?.message).toBe("Azure DevOps cannot be reached.");
    failNext(false);
    expect(ready(await store.cycle("fast")).stale).toBeUndefined();
  });

  it("offline: every failed cycle keeps the same list on screen, never an error, and the next one retries (001 T028)", async () => {
    const { store, failNext, log, first } = await loaded();
    failNext();
    const a = ready(await store.cycle("fast"));
    const b = ready(await store.cycle("slow"));
    const c = ready(await store.cycle("fast"));
    expect(a.data).toBe(first.data);
    expect(b.data).toBe(first.data);
    expect(c.data).toBe(first.data);
    expect(c.stale?.since).toBe(a.stale?.since);
    const before = log.queries.length;
    failNext(false);
    const d = ready(await store.cycle("fast"));
    expect(log.queries.length).toBe(before + 1);
    expect(d.stale).toBeUndefined();
  });

  it("a cycle while another load runs does nothing", async () => {
    const { store, log, hold } = await loaded();
    const open = hold();
    const slow = store.cycle("slow");
    await store.cycle("fast");
    open();
    await slow;
    expect(log.queries).toHaveLength(2); // the slow cycle's: feed and ids
  });

  it("an answer that comes after a Refresh does not move the mark back", async () => {
    const { store, log, hold, first } = await loaded();
    const open = hold();
    const fast = store.cycle("fast"); // held: its feed answer comes after the Refresh's
    await store.refresh(connection(), me);
    const kept = ready(store.state).data.asOf;
    open();
    await fast;
    expect(ready(store.state).data.asOf).toBe(kept);
    expect(kept).not.toBe(first.data.asOf);
    const marks = log.queries
      .filter((q) => q.wiql.includes("ChangedDate"))
      .map((q) => since(q.wiql));
    log.queries.length = 0;
    await store.cycle("fast");
    expect(since(log.queries[0]!.wiql) >= marks[marks.length - 1]!).toBe(true);
  });
});
