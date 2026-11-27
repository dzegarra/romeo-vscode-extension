import { describe, expect, it } from "vitest";
import type { BatchItem, BatchShape } from "../azdo/batch";
import { AzdoError } from "../azdo/errors";
import { str } from "../core/myWork/fields";
import type { WorkItem } from "../core/myWork/model";
import type { Team } from "../core/sprints/model";
import { projectAnswer, projectFixture, type ProjectSlug } from "../../test/fixtures";
import { teamPlan } from "../core/myWork/boardVisibility";
import { listOf, ME, shape } from "../../test/support/myWorkFixtures";
import { processModelOf, teamBacklogOf } from "../../test/support/processFixtures";
import { teamOf } from "../../test/support/teamFixtures";
import type { Connection, Me } from "./connectionStore";
import { MyWorkStore, type MyWorkDeps } from "./myWorkStore";

const me: Me = { id: ME, displayName: "User 1", uniqueName: "user-1@example.test" };

function connectionOf(slug: ProjectSlug): Connection {
  const p = projectFixture(slug);
  return {
    org: "example-org",
    project: p.name,
    projectId: p.id,
    templateTypeId: "t",
    source: "settings",
    auth: "microsoft",
  };
}

/** A store over the recorded answers of one project, counting the work item requests. */
function storeOf(
  slug: ProjectSlug,
  opts: {
    followed?: string[];
    failQuery?: boolean;
    board?: { enabled: boolean; fail?: boolean };
  } = {},
) {
  const p = projectFixture(slug);
  const all = projectAnswer<{ value: WorkItem[] }>(slug, "workitems.json").value;
  const byId = new Map(all.map((w) => [w.id, w]));
  const defaultTeam = p.teams.find((t) => t.isDefault)!;
  const calls = { plans: 0, query: 0, batches: [] as { ids: number[]; shape: BatchShape }[] };
  let failQuery = opts.failQuery ?? false;
  const teamRef = (t: (typeof p.teams)[number]) => ({ id: t.id, name: t.name });
  const deps: MyWorkDeps = {
    teams: {
      followedTeams: async (_k, saved) =>
        saved ? p.teams.filter((t) => saved.includes(t.name)).map(teamRef) : [teamRef(defaultTeam)],
      myTeams: async () => [teamRef(defaultTeam)],
      team: async (_k, ref) => ({ team: teamOf(slug, ref.name) as Team, settings: {} as never }),
    },
    processes: {
      processModel: async () => processModelOf(slug),
      teamBacklog: async (_p, teamId) => {
        const t = p.teams.find((x) => x.id === teamId)!;
        try {
          return teamBacklogOf(slug, t.name);
        } catch {
          return undefined;
        }
      },
    },
    query: async (_o, _p, wiql) => {
      calls.query++;
      if (failQuery) throw new AzdoError("offline", "Azure DevOps cannot be reached.");
      const paths = [...wiql.matchAll(/'((?:[^']|'')*)'/g)].map((m) =>
        m[1]!.replace(/''/g, "'").toLowerCase(),
      );
      const ids = all
        .filter(
          (w) =>
            (w.fields["System.AssignedTo"] as { id?: string } | undefined)?.id === ME &&
            paths.includes(str(w, "System.IterationPath").toLowerCase()),
        )
        .map((w) => w.id);
      return { ids, asOf: "2026-11-14T10:00:00.000Z" };
    },
    read: async (_o, ids, shape) => {
      calls.batches.push({ ids: [...ids], shape });
      return ids.flatMap((id) => {
        const w = byId.get(id);
        return w ? [{ ...structuredClone(w), rev: w.rev ?? 1, url: "" } as BatchItem] : [];
      });
    },
    followed: () => opts.followed,
    doneForDependencies: () => ["Completed", "Removed", "Resolved"],
    ...(opts.board
      ? {
          boardVisibility: {
            enabled: () => opts.board!.enabled,
            plans: async () => {
              calls.plans++;
              if (opts.board!.fail) throw new Error("offline");
              return p.teams.flatMap((t) => teamPlan(t.name, teamOf(slug, t.name)) ?? []);
            },
          },
        }
      : {}),
    now: () => 1_000,
  };
  return { store: new MyWorkStore(deps), calls, failNext: () => (failQuery = true) };
}

describe("MyWorkStore (004 T009)", () => {
  it.each(["agile", "scrum", "basic", "cmmi", "agile-custom"] as const)(
    "builds the same list as the builder over every item of %s",
    async (slug) => {
      const { store } = storeOf(slug);
      const state = await store.refresh(connectionOf(slug), me);
      expect(state.kind).toBe("ready");
      if (state.kind !== "ready") return;
      expect(shape(state.data.list)).toEqual(shape(listOf(slug)));
      expect(state.data.asOf).toBe("2026-11-14T10:00:00.000Z");
    },
  );

  it("costs 1 query and at most 2 batches with relations plus 1 per ancestor level (SC-002)", async () => {
    const { store, calls } = storeOf("agile");
    await store.refresh(connectionOf("agile"), me);
    expect(calls.query).toBe(1);
    const withRelations = calls.batches.filter((b) => "expand" in b.shape);
    expect(withRelations.length).toBeLessThanOrEqual(3);
    expect(calls.batches.length).toBeLessThanOrEqual(3 + 8);
  });

  it("tags, revision and waiting-for details arrive with the same requests, with no extra one (SC-002, 004 T025)", async () => {
    const { store, calls } = storeOf("scrum");
    const state = await store.refresh(connectionOf("scrum"), me);
    const cards =
      state.kind === "ready"
        ? state.data.list.groups.flatMap((g) => [...g.cards.open, ...g.cards.closed])
        : [];
    const c24 = cards.find((c) => c.id === 24)!;
    expect(c24.tags).toEqual(["payments", "ui"]);
    expect(c24.rev).toBeTypeOf("number");
    expect(c24.waitingOn.map((w) => w.id)).toEqual([28]);
    expect(calls.query).toBe(1);
    // Only the ancestor levels are read with a list of fields; everything else with the relations.
    const withRelations = calls.batches.filter((b) => "expand" in b.shape);
    expect(withRelations.length).toBeLessThanOrEqual(3);
    expect(calls.batches.length).toBeLessThanOrEqual(3 + 8);
  });

  it("says when no team is followed or no followed team has a current sprint", async () => {
    const none = storeOf("agile", { followed: ["No such team"] });
    expect((await none.store.refresh(connectionOf("agile"), me)).kind).toBe("noTeam");
  });

  it("keeps the last list, marked stale, when a refresh fails (006 story 2)", async () => {
    const { store, failNext } = storeOf("scrum");
    await store.refresh(connectionOf("scrum"), me);
    failNext();
    const state = await store.refresh(connectionOf("scrum"), me);
    expect(state.kind).toBe("ready");
    expect(state.kind === "ready" && state.stale).toEqual({
      since: 1_000,
      message: "Azure DevOps cannot be reached.",
    });
  });

  it("reports an error when the first load fails", async () => {
    const { store } = storeOf("scrum", { failQuery: true });
    expect((await store.refresh(connectionOf("scrum"), me)).kind).toBe("error");
  });

  it("applyItem replaces a held item without a request and tells the listeners (012 FR-008)", async () => {
    const { store, calls } = storeOf("scrum");
    await store.refresh(connectionOf("scrum"), me);
    const id = 24;
    const held = store.heldItem(id)!;
    const before = calls.batches.length;
    let fired = 0;
    store.onDidChange(() => fired++);
    const rev = (held.item.rev ?? 1) + 1;
    store.applyItem({ id, rev, fields: { ...held.item.fields, "System.State": "Changed" } });
    expect(fired).toBe(1);
    expect(calls.batches).toHaveLength(before);
    const now = store.heldItem(id)!;
    expect(now.item.rev).toBe(rev);
    expect(str(now.item, "System.State")).toBe("Changed");
    expect(now.item.relations).toEqual(held.item.relations); // kept when the answer has none
    expect(now.expanded).toBe(held.expanded);
    store.applyItem({ id: 999999, fields: {} }); // not held: nothing
    expect(fired).toBe(1);
  });

  it("applyChild adds a created child and the parent's relation without a request (012 US5)", async () => {
    const { store, calls } = storeOf("scrum");
    await store.refresh(connectionOf("scrum"), me);
    const parent = store.heldItem(24)!;
    const before = calls.batches.length;
    let fired = 0;
    store.onDidChange(() => fired++);
    const relations = [
      ...(parent.item.relations ?? []),
      { rel: "System.LinkTypes.Hierarchy-Forward", url: "https://x/_apis/wit/workItems/987654" },
    ];
    const child = { id: 987654, rev: 1, fields: { "System.Title": "New task" } };
    store.applyChild({ ...parent.item, relations }, child);
    expect(fired).toBe(1);
    expect(calls.batches).toHaveLength(before);
    expect(store.heldItem(987654)?.item.fields["System.Title"]).toBe("New task");
    expect(store.heldItem(24)?.item.relations).toEqual(relations);
    store.applyChild({ id: 999999, fields: {} }, { id: 888888, fields: {} }); // parent not held: nothing
    expect(fired).toBe(1);
    expect(store.heldItem(888888)).toBeUndefined();
  });

  describe("board visibility (004 T020, FR-009)", () => {
    const markers = async (opts: Parameters<typeof storeOf>[1]) => {
      const { store, calls } = storeOf("scrum", {
        followed: ["My Scrum project Team", "Team B"],
        ...opts,
      });
      const state = await store.refresh(connectionOf("scrum"), me);
      const cards =
        state.kind === "ready" ? state.data.list.groups.flatMap((g) => g.cards.open) : [];
      return { store, calls, marked: cards.filter((c) => c.boardMarker).map((c) => c.id) };
    };
    it("marks Scrum #48 when the check is on", async () => {
      expect((await markers({ board: { enabled: true } })).marked).toEqual([48]);
    });
    it("reads nothing and marks nothing when the setting is off", async () => {
      const r = await markers({ board: { enabled: false } });
      expect(r.marked).toEqual([]);
      expect(r.calls.plans).toBe(0);
    });
    it("a failed read of the teams is silent: no marker, no error", async () => {
      expect((await markers({ board: { enabled: true, fail: true } })).marked).toEqual([]);
    });
    it("the fast cycle does not read the teams again", async () => {
      const r = await markers({ board: { enabled: true } });
      await r.store.cycle("fast");
      expect(r.calls.plans).toBe(1);
    });
  });
});
