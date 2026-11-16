import { describe, expect, it } from "vitest";
import type { BatchItem, BatchShape } from "../azdo/batch";
import { AzdoError } from "../azdo/errors";
import { str } from "../core/myWork/fields";
import type { MyWorkList, WorkItem } from "../core/myWork/model";
import type { Team } from "../core/sprints/model";
import { projectAnswer, projectFixture } from "../../test/fixtures";
import { ME } from "../../test/support/myWorkFixtures";
import { processModelOf, teamBacklogOf } from "../../test/support/processFixtures";
import { teamOf } from "../../test/support/teamFixtures";
import type { Connection, Me } from "./connectionStore";
import { MyWorkStore, type MyWorkDeps, type MyWorkState } from "./myWorkStore";

// The fast and slow cycles of 006 (T010, T011, FR-007..FR-009) on the recorded Agile project.
// The fake server keeps a clock: every query answers with the time as `asOf`, and an edit stamps
// the item with the next time, so "changed since" finds exactly the edits after the previous answer.

const me: Me = { id: ME, displayName: "User 1", uniqueName: "user-1@example.test" };
const SLUG = "agile";
const T0 = Date.parse("2026-11-14T10:00:00.000Z");
const iso = (tick: number) => new Date(T0 + tick * 1000).toISOString();

const connection = (): Connection => {
  const p = projectFixture(SLUG);
  return {
    org: "example-org",
    project: p.name,
    projectId: p.id,
    templateTypeId: "t",
    source: "settings",
    auth: "microsoft",
  };
};

const assignee = (w: WorkItem) =>
  (w.fields["System.AssignedTo"] as { id?: string } | undefined)?.id;

function server() {
  const p = projectFixture(SLUG);
  const items = new Map(
    projectAnswer<{ value: WorkItem[] }>(SLUG, "workitems.json").value.map((w) => [
      w.id,
      structuredClone(w),
    ]),
  );
  const changedAt = new Map<number, number>();
  let tick = 0;
  const log = {
    queries: [] as { wiql: string; timePrecision: boolean | undefined }[],
    batches: [] as { ids: number[]; shape: BatchShape }[],
  };
  let fail = false;
  let gate: Promise<void> | undefined;
  const defaultTeam = p.teams.find((t) => t.isDefault)!;
  const teamRef = { id: defaultTeam.id, name: defaultTeam.name };

  const deps: MyWorkDeps = {
    teams: {
      followedTeams: async () => [teamRef],
      myTeams: async () => [teamRef],
      team: async (_k, ref) => ({ team: teamOf(SLUG, ref.name) as Team, settings: {} as never }),
    },
    processes: {
      processModel: async () => processModelOf(SLUG),
      teamBacklog: async () => teamBacklogOf(SLUG, defaultTeam.name),
    },
    query: async (_o, _p, wiql, options) => {
      log.queries.push({ wiql, timePrecision: options.timePrecision });
      const held = gate; // holds this query only
      gate = undefined;
      if (held) await held;
      if (fail) throw new AzdoError("offline", "Azure DevOps cannot be reached.");
      const paths = [...wiql.matchAll(/IN \(([^)]*)\)/g)].flatMap((m) =>
        [...m[1]!.matchAll(/'((?:[^']|'')*)'/g)].map((x) =>
          x[1]!.replace(/''/g, "'").toLowerCase(),
        ),
      );
      const since = /\[System\.ChangedDate\] >= '([^']+)'/.exec(wiql)?.[1];
      const sinceTick = since === undefined ? undefined : (Date.parse(since) - T0) / 1000;
      const ids = [...items.values()]
        .filter(
          (w) =>
            assignee(w) === ME &&
            paths.includes(str(w, "System.IterationPath").toLowerCase()) &&
            (sinceTick === undefined || (changedAt.get(w.id) ?? -1) >= sinceTick),
        )
        .map((w) => w.id)
        .sort((a, b) => a - b);
      const asOf = iso(tick++);
      return { ids, asOf };
    },
    read: async (_o, ids, shape) => {
      log.batches.push({ ids: [...ids], shape });
      return ids.flatMap((id) => {
        const w = items.get(id);
        if (!w) return [];
        const b = structuredClone(w);
        if ("fields" in shape) delete b.relations;
        return [{ ...b, rev: w.rev ?? 1, url: "" } as BatchItem];
      });
    },
    followed: () => undefined,
    doneForDependencies: () => ["Completed", "Removed", "Resolved"],
    now: () => 1_000,
  };

  return {
    store: new MyWorkStore(deps),
    items,
    log,
    reset: () => {
      log.queries.length = 0;
      log.batches.length = 0;
    },
    /** A field edit: raises rev and ChangedDate, so "changed since" sees it. */
    edit: (id: number, change: (w: WorkItem) => void) => {
      const w = items.get(id)!;
      change(w);
      w.rev = (w.rev ?? 1) + 1;
      changedAt.set(id, tick++);
    },
    /** A link or tag change: neither rev nor ChangedDate moves (API-WI-5, API-WI-13). */
    silent: (id: number, change: (w: WorkItem) => void) => {
      change(items.get(id)!);
    },
    failNext: (on = true) => (fail = on),
    /** The next query waits until `open()`. */
    hold: () => {
      let open!: () => void;
      gate = new Promise((r) => (open = r));
      return () => open();
    },
  };
}

const ready = (s: MyWorkState) => {
  if (s.kind !== "ready") throw new Error(`not ready: ${s.kind}`);
  return s;
};
const cards = (list: MyWorkList) =>
  list.groups.flatMap((g) => [
    ...g.cards.open,
    ...g.cards.closed,
    ...g.other.open,
    ...g.other.closed,
  ]);
const card = (s: MyWorkState, id: number) => cards(ready(s).data.list).find((c) => c.id === id);

/** One of my items that is a card (not a task row) in the first load. */
async function loaded() {
  const srv = server();
  const first = ready(await srv.store.refresh(connection(), me));
  const mineCard = cards(first.data.list).find((c) => !c.notAssignedToMe)!;
  srv.reset();
  return { ...srv, first, mineCard };
}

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

  it("the next changed-since uses the asOf of the previous answer (T007)", async () => {
    const { store, log } = await loaded();
    const a = ready(await store.cycle("fast")).data.asOf;
    await store.cycle("fast");
    expect(log.queries[1]!.wiql).toContain(`>= '${a}'`);
  });

  it("a change by someone else reaches the card with 1 query and 1 batch of that item", async () => {
    const { store, log, edit, mineCard } = await loaded();
    edit(mineCard.id, (w) => (w.fields["System.Title"] = "Renamed in the web UI"));
    const s = await store.cycle("fast");
    expect(card(s, mineCard.id)?.title).toBe("Renamed in the web UI");
    expect(log.queries).toHaveLength(1);
    expect(log.batches).toEqual([{ ids: [mineCard.id], shape: { expand: "relations" } }]);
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

  it("a change without a new revision (link, tag rename) shows on the slow cycle only (FR-009)", async () => {
    const { store, silent, mineCard } = await loaded();
    silent(mineCard.id, (w) => (w.fields["System.Title"] = "Changed without a revision"));
    expect(card(await store.cycle("fast"), mineCard.id)?.title).not.toBe(
      "Changed without a revision",
    );
    expect(card(await store.cycle("slow"), mineCard.id)?.title).toBe("Changed without a revision");
  });

  it("the slow cycle: the full ids query and one batch of every listed item with its relations", async () => {
    const { store, log, first } = await loaded();
    const s = ready(await store.cycle("slow"));
    expect(log.queries).toHaveLength(1);
    expect(log.queries[0]!.wiql).not.toContain("ChangedDate");
    const withRelations = log.batches.filter((b) => "expand" in b.shape);
    expect(withRelations).toHaveLength(1);
    expect(cards(s.data.list).map((c) => c.id)).toEqual(cards(first.data.list).map((c) => c.id));
  });

  it("a failed cycle keeps the list, marked stale; the next one clears it (006 story 2)", async () => {
    const { store, failNext } = await loaded();
    failNext();
    expect(ready(await store.cycle("fast")).stale?.message).toBe("Azure DevOps cannot be reached.");
    failNext(false);
    expect(ready(await store.cycle("fast")).stale).toBeUndefined();
  });

  it("a cycle while another load runs does nothing", async () => {
    const { store, log, hold } = await loaded();
    const open = hold();
    const slow = store.cycle("slow");
    await store.cycle("fast");
    open();
    await slow;
    expect(log.queries).toHaveLength(1);
  });

  it("an answer dropped by a later Refresh does not move the watermark", async () => {
    const { store, log, hold, first } = await loaded();
    const open = hold();
    const fast = store.cycle("fast"); // held: it answers after the Refresh, with a later asOf
    await store.refresh(connection(), me);
    const kept = ready(store.state).data.asOf;
    open();
    await fast;
    expect(ready(store.state).data.asOf).toBe(kept);
    log.queries.length = 0;
    await store.cycle("fast");
    expect(log.queries[0]!.wiql).toContain(`>= '${kept}'`);
    expect(kept).not.toBe(first.data.asOf);
  });
});
