import type { BatchItem, BatchShape } from "../../src/azdo/batch";
import { AzdoError } from "../../src/azdo/errors";
import { str } from "../../src/core/myWork/fields";
import type { MyWorkList, WorkItem } from "../../src/core/myWork/model";
import type { Team } from "../../src/core/sprints/model";
import type { Connection, Me } from "../../src/store/connectionStore";
import { ChangeFeeds } from "../../src/store/data/changeFeed";
import { Readers } from "../../src/store/data/readers";
import { MyWorkStore, type MyWorkDeps, type MyWorkState } from "../../src/store/myWorkStore";
import { projectAnswer, projectFixture } from "../fixtures";
import { ME } from "./myWorkFixtures";
import { processModelOf, teamBacklogOf } from "./processFixtures";
import { teamOf } from "./teamFixtures";

// A fake Azure DevOps for the sprint list's cycles (006 T010, T011, T026), over the recorded
// Agile project. It keeps a clock: every query answers with the time as `asOf`, and an edit stamps
// the item with the next time, so "changed since" finds exactly the edits after the previous answer.
// Several stores (windows) can share one server: its log counts the requests of all of them.

export const me: Me = { id: ME, displayName: "User 1", uniqueName: "user-1@example.test" };
const SLUG = "agile";
const T0 = Date.parse("2026-11-14T10:00:00.000Z");
const iso = (tick: number) => new Date(T0 + tick * 1000).toISOString();

export const connection = (): Connection => {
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

export function server() {
  const p = projectFixture(SLUG);
  const items = new Map(
    projectAnswer<{ value: WorkItem[] }>(SLUG, "workitems.json").value.map((w) => [
      w.id,
      structuredClone(w),
    ]),
  );
  const changedAt = new Map<number, number>();
  const changed_ = (id: number) => changedAt.get(id);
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
      if (wiql.includes("[System.TeamProject] =")) {
        // The change feed: every item of the project changed since the mark.
        const changed = [...items.values()]
          .filter((w) => (changed_(w.id) ?? -1) >= (sinceTick ?? -1))
          .map((w) => w.id)
          .sort((a, b) => a - b);
        return { ids: changed, asOf: iso(tick++) };
      }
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
    doneForDependencies: () => ["Completed", "Removed"],
    now: () => 1_000,
  };

  /** The deps of one window: its own layer and its own change feed (shared fetch when `over` has one). */
  const windowDeps = (over: Partial<MyWorkDeps> = {}): MyWorkDeps => {
    const d = { ...deps, ...over };
    const readers = new Readers({ read: d.read, now: d.now });
    const feeds = new ChangeFeeds((org) => readers.of(org), {
      query: d.query,
      ...(d.now ? { now: d.now } : {}),
      ...(d.shared
        ? {
            shared: {
              fetch: d.shared.fetch,
              intervals: d.shared.intervals,
              ...(d.shared.onUsed ? { onUsed: d.shared.onUsed } : {}),
            },
          }
        : {}),
    });
    return { ...d, reader: (org) => readers.of(org), feed: (org) => feeds.of(org) };
  };

  return {
    deps,
    windowDeps,
    store: new MyWorkStore(windowDeps()),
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

export const ready = (s: MyWorkState) => {
  if (s.kind !== "ready") throw new Error(`not ready: ${s.kind}`);
  return s;
};
export const cards = (list: MyWorkList) =>
  list.groups.flatMap((g) => [
    ...g.cards.open,
    ...g.cards.closed,
    ...g.other.open,
    ...g.other.closed,
  ]);
export const card = (s: MyWorkState, id: number) =>
  cards(ready(s).data.list).find((c) => c.id === id);

/** One of my items that is a card (not a task row) in the first load. */
export async function loaded() {
  const srv = server();
  const first = ready(await srv.store.refresh(connection(), me));
  const mineCard = cards(first.data.list).find((c) => !c.notAssignedToMe)!;
  srv.reset();
  return { ...srv, first, mineCard };
}
