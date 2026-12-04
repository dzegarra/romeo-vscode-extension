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
import { AnalyticsRefused } from "../azdo/endpoints/analytics";
import { MyWorkStore, type MyWorkDeps } from "./myWorkStore";
import { BranchStore } from "./branchStore";
import { LinkedItemsStore } from "./linkedItemsStore";
import { PullRequestStore } from "./pullRequestStore";
import type { BranchFacts, PullRequestFacts, ReviewFacts } from "../core/sidebar/inputs";
import { SidebarFacts } from "./sidebarFacts";
import {
  recordedAnswers,
  recordedEvaluations,
  recordedThreads,
} from "../../test/support/pullRequestFixtures";
import { ProcessStore } from "./processStore";
import { fixtureGateway } from "../../test/support/processGateway";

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
    processes?: MyWorkDeps["processes"];
    /** Awaited by the query: lets a test change something while a load is in flight. */
    gate?: () => Promise<void>;
    /** The Analytics sprint count: answers, or refuses like a 403 (019 FR-011). */
    analytics?: "ok" | "refused" | "404" | "500" | "offline" | "notJson" | "empty";
  } = {},
) {
  const p = projectFixture(slug);
  const all = projectAnswer<{ value: WorkItem[] }>(slug, "workitems.json").value;
  const byId = new Map(all.map((w) => [w.id, w]));
  const defaultTeam = p.teams.find((t) => t.isDefault)!;
  const calls = {
    plans: 0,
    query: 0,
    count: 0,
    batches: [] as { ids: number[]; shape: BatchShape }[],
    wiql: [] as string[],
    excluded: [] as string[][],
  };
  let failQuery = opts.failQuery ?? false;
  const teamRef = (t: (typeof p.teams)[number]) => ({ id: t.id, name: t.name });
  const deps: MyWorkDeps = {
    teams: {
      followedTeams: async (_k, saved) =>
        saved ? p.teams.filter((t) => saved.includes(t.name)).map(teamRef) : [teamRef(defaultTeam)],
      myTeams: async () => [teamRef(defaultTeam)],
      team: async (_k, ref) => ({ team: teamOf(slug, ref.name) as Team, settings: {} as never }),
    },
    processes: opts.processes ?? {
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
      calls.wiql.push(wiql);
      await opts.gate?.();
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
    sprintCounts: async (_o, _p, _path, _areas, excluded) => {
      calls.count++;
      calls.excluded.push([...excluded]);
      if (opts.analytics === "refused") throw new AnalyticsRefused("no access");
      if (opts.analytics === "404") throw new AzdoError("http", "Not found.", 404);
      if (opts.analytics === "500") throw new AzdoError("http", "Server error.", 500);
      if (opts.analytics === "offline") throw new AzdoError("offline", "Cannot be reached.");
      if (opts.analytics === "notJson") throw new SyntaxError("Unexpected token <");
      if (opts.analytics === "empty") return { byCategory: {}, total: 0 };
      return { byCategory: { Proposed: 1, InProgress: 2, Completed: 3 }, total: 6 };
    },
    followed: () => opts.followed,
    doneForDependencies: () => ["Completed", "Removed"],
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

  it("an item read with its relations that has none holds an empty list, not an unread one (025)", async () => {
    // Azure DevOps leaves `relations` out of an item with no links: the card's own links are known.
    for (const slug of ["agile", "scrum", "basic", "cmmi"] as const) {
      const { store } = storeOf(slug);
      const state = await store.refresh(connectionOf(slug), me);
      const cards =
        state.kind === "ready"
          ? state.data.list.groups.flatMap((g) => [...g.cards.open, ...g.cards.closed])
          : [];
      const mine = cards.filter((c) => !c.notAssignedToMe && store.heldItem(c.id)?.expanded);
      expect(mine.length).toBeGreaterThan(0);
      for (const c of mine) expect(store.heldItem(c.id)?.item.relations).toBeInstanceOf(Array);
    }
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

describe("MyWorkStore recolor (014 T054)", () => {
  /** A real process store over the recorded answers, with a setting the test changes. */
  function withColors() {
    const gw = fixtureGateway("agile");
    let setting: unknown;
    let clock = 0;
    const processes = new ProcessStore(
      gw.gateway,
      () => clock,
      () => setting,
    );
    return {
      processes,
      calls: gw.calls,
      set: (v: unknown) => (setting = v),
      expire: () => (clock = 25 * 60 * 60 * 1000),
    };
  }
  const conn = connectionOf("agile");
  const stateOf = (
    m: { types: { states: { name: string; color?: string; overridden?: true }[] }[] },
    name: string,
  ) => m.types.flatMap((t) => t.states).find((x) => x.name === name)!;
  const pick = async (processes: ProcessStore) => {
    const model = await processes.processModel({
      org: conn.org,
      project: conn.project,
      templateTypeId: "t",
    });
    return model.types.flatMap((t) => t.states)[0]!.name;
  };

  it("recolors the held process with no request and no change event; removing restores it", async () => {
    const c = withColors();
    const { store, calls } = storeOf("agile", { processes: c.processes });
    const loaded = await store.refresh(conn, me);
    if (loaded.kind !== "ready") throw new Error("not ready");
    const name = await pick(c.processes);
    const original = stateOf(loaded.data.process, name).color;
    const requests = { gateway: c.calls.length, query: calls.query, batches: calls.batches.length };
    let changes = 0;
    let recolors = 0;
    store.onDidChange(() => changes++);
    store.onDidRecolor(() => recolors++);

    c.set({ "*": { "*": { [name]: "#123456" } } });
    store.recolor();
    const red = store.state;
    if (red.kind !== "ready") throw new Error("not ready");
    expect(stateOf(red.data.process, name)).toMatchObject({ color: "#123456", overridden: true });
    expect(red.data.loadedAt).toBe(loaded.data.loadedAt);
    expect(red.data.list).toBe(loaded.data.list);
    expect(recolors).toBe(1);

    c.set(undefined);
    store.recolor();
    const back = store.state;
    if (back.kind !== "ready") throw new Error("not ready");
    expect(stateOf(back.data.process, name).color).toBe(original);
    expect(stateOf(back.data.process, name).overridden).toBeUndefined();
    store.recolor(); // nothing changed: nothing fired
    expect(recolors).toBe(2);
    expect(changes).toBe(0);
    expect({ gateway: c.calls.length, query: calls.query, batches: calls.batches.length }).toEqual(
      requests,
    );
  });

  it("an expired process cache still recolors with no request", async () => {
    const c = withColors();
    const { store } = storeOf("agile", { processes: c.processes });
    await store.refresh(conn, me);
    const name = await pick(c.processes);
    const requests = c.calls.length;
    c.expire();
    c.set({ "*": { "*": { [name]: "#123456" } } });
    store.recolor();
    const s = store.state;
    if (s.kind !== "ready") throw new Error("not ready");
    expect(stateOf(s.data.process, name).color).toBe("#123456");
    expect(c.calls.length).toBe(requests);
  });

  it("a later delta cycle keeps the new colors", async () => {
    const c = withColors();
    const { store } = storeOf("agile", { processes: c.processes });
    await store.refresh(conn, me);
    const name = await pick(c.processes);
    c.set({ "*": { "*": { [name]: "#123456" } } });
    store.recolor();
    await store.cycle("fast");
    const s = store.state;
    if (s.kind !== "ready") throw new Error("not ready");
    expect(stateOf(s.data.process, name).color).toBe("#123456");
    c.set(undefined);
    await store.cycle("fast");
    const t = store.state;
    if (t.kind !== "ready") throw new Error("not ready");
    expect(stateOf(t.data.process, name).overridden).toBeUndefined();
  });

  it("a load in flight that read the old setting does not bring the old colors back", async () => {
    const c = withColors();
    let release!: () => void;
    let hold = false;
    const gate = () => (hold ? new Promise<void>((r) => (release = r)) : Promise.resolve());
    const { store } = storeOf("agile", { processes: c.processes, gate });
    await store.refresh(conn, me);
    const name = await pick(c.processes);
    hold = true;
    const loading = store.refresh(conn, me);
    await new Promise((r) => setTimeout(r, 0));
    c.set({ "*": { "*": { [name]: "#123456" } } }); // after the model was read, before the commit
    store.recolor();
    hold = false;
    release();
    await loading;
    const s = store.state;
    if (s.kind !== "ready") throw new Error("not ready");
    expect(stateOf(s.data.process, name).color).toBe("#123456");
  });
});

describe("the sprint counts of a refresh (019 FR-011, SC-002)", () => {
  it("one Analytics request per shown sprint, in the data of each sprint", async () => {
    const { store, calls } = storeOf("scrum");
    const state = await store.refresh(connectionOf("scrum"), me);
    if (state.kind !== "ready") throw new Error("not ready");
    expect(calls.count).toBe(state.data.groups.length);
    expect(calls.query).toBe(1);
    expect([...(state.data.sprintCounts?.values() ?? [])]).toEqual(
      state.data.groups.map(() => ({
        byCategory: { Proposed: 1, InProgress: 2, Completed: 3 },
        total: 6,
      })),
    );
  });

  it("a refusal falls back to three WIQL counts per sprint and is remembered for the session", async () => {
    const { store, calls } = storeOf("scrum", { analytics: "refused" });
    const state = await store.refresh(connectionOf("scrum"), me);
    if (state.kind !== "ready") throw new Error("not ready");
    const sprints = state.data.groups.length;
    expect(calls.count).toBe(sprints); // the one refused request
    expect(calls.query).toBe(1 + 3 * sprints);
    // The one-sprint fixture: the budget's 26 = 24 others + the query + the count. On the first
    // refresh with a refusal the refused request still counts: 24 + 1 + 4 = 29; later refreshes
    // of the session skip Analytics: 24 + 4 = 28.
    expect({ sprints, total: 24 + calls.count + calls.query }).toEqual({ sprints: 1, total: 29 });
    expect(state.data.sprintCounts?.size).toBe(sprints);
    const [count1, query1] = [calls.count, calls.query];
    const second = await store.refresh(connectionOf("scrum"), me, { force: true });
    expect(second.kind).toBe("ready");
    expect(calls.count).toBe(count1); // no Analytics request again
    expect(24 + calls.count - count1 + calls.query - query1).toBe(28);
  });
});

describe("an Analytics failure other than a refusal (019 FR-011)", () => {
  const failures = ["404", "500", "offline", "notJson"] as const;

  it.each(failures)(
    "%s: the WIQL counts of that refresh, asked again on the next",
    async (mode) => {
      const refused = storeOf("scrum", { analytics: "refused" });
      const expected = await refused.store.refresh(connectionOf("scrum"), me);
      const { store, calls } = storeOf("scrum", { analytics: mode });
      const state = await store.refresh(connectionOf("scrum"), me);
      if (state.kind !== "ready" || expected.kind !== "ready") throw new Error("not ready");
      const sprints = state.data.groups.length;
      expect(state.data.sprintCounts).toEqual(expected.data.sprintCounts);
      expect(state.data.sprintCounts?.size).toBe(sprints);
      expect(calls.count).toBe(sprints);
      expect(calls.query).toBe(1 + 3 * sprints);
      expect(24 + calls.count + calls.query).toBe(29);
      const [count1, query1] = [calls.count, calls.query];
      await store.refresh(connectionOf("scrum"), me, { force: true });
      expect(calls.count - count1).toBe(sprints); // asked again: not remembered
      expect(calls.query - query1).toBe(1 + 3 * sprints); // the list query + the WIQL counts
    },
  );

  it("an empty answer is kept: total 0, no WIQL", async () => {
    const { store, calls } = storeOf("scrum", { analytics: "empty" });
    const state = await store.refresh(connectionOf("scrum"), me);
    if (state.kind !== "ready") throw new Error("not ready");
    expect([...(state.data.sprintCounts?.values() ?? [])].map((c) => c.total)).toEqual(
      state.data.groups.map(() => 0),
    );
    expect(calls.query).toBe(1);
    expect(24 + calls.count + calls.query).toBe(26);
  });
});

describe("the sprint counts leave out the task level (019 FR-014)", () => {
  const taskTypes = (state: Awaited<ReturnType<MyWorkStore["refresh"]>>) =>
    state.kind === "ready" ? (state.data.taskTypes ?? []) : [];

  it("Analytics gets the task types of the team backlogs, from the metadata", async () => {
    const { store, calls } = storeOf("scrum");
    const state = await store.refresh(connectionOf("scrum"), me);
    expect(taskTypes(state).length).toBeGreaterThan(0);
    expect(calls.excluded).toEqual([taskTypes(state)]);
  });

  it("the WIQL fallback says NOT IN the same types", async () => {
    const { store, calls } = storeOf("scrum", { analytics: "refused" });
    const state = await store.refresh(connectionOf("scrum"), me);
    const counting = calls.wiql.filter((w) => w.includes("[System.State] IN"));
    expect(counting).toHaveLength(3);
    const list = taskTypes(state)
      .map((t) => `'${t.replace(/'/g, "''")}'`)
      .join(", ");
    for (const w of counting) expect(w).toContain(`[System.WorkItemType] NOT IN (${list})`);
  });
});

describe("the request budget of a sidebar refresh (018 T003, SC-002)", () => {
  it("costs a pinned number of requests for items, tasks, pull requests, reviewers and CI", async () => {
    const { store, calls } = storeOf("scrum");
    const state = await store.refresh(connectionOf("scrum"), me);
    expect(state.kind).toBe("ready");
    const cards =
      state.kind === "ready" ? state.data.list.groups.flatMap((g) => [...g.cards.open]) : [];
    const all = recordedAnswers("scrum");
    const active = all.filter((p) => p.status === "active");
    const done = all.filter((p) => p.status === "completed");
    const pr = { list: 0, byId: 0, evaluations: 0, threads: 0, iterations: 0, links: 0, stats: 0 };
    let clock = Date.parse("2026-11-15T20:00:00Z");
    const prs = new PullRequestStore({
      list: async (_o, _p, c) => {
        pr.list++;
        if (c.status === "active") return active;
        return c.reviewerId ? [] : done.filter((p) => p.createdBy.id === c.creatorId);
      },
      byId: async (_o, id) => {
        pr.byId++;
        return all.find((p) => p.pullRequestId === id)!;
      },
      evaluations: async (_o, _p, _pid, id) => {
        pr.evaluations++;
        return recordedEvaluations("scrum", id);
      },
      threads: async (_o, _r, id) => {
        pr.threads++;
        return recordedThreads("scrum", id);
      },
      iterations: async () => {
        pr.iterations++;
        return [];
      },
      // Canvas v208: each shown PR reads its own links once (a card's PR or not).
      workItemIds: async () => {
        pr.links++;
        return [];
      },
      // 020: one read per (repository, target) of my active PRs.
      branchStats: async () => {
        pr.stats++;
        return new Map();
      },
      now: () => clock,
    });
    // Every active PR is linked to the first card: items, tasks and their pull requests.
    const linked = cards.map((c, i) => ({
      id: c.id,
      pullRequestRefs: i
        ? []
        : active.map((p) => ({ repoId: p.repository.id, id: p.pullRequestId })),
    }));
    await prs.refresh({
      connection: { org: "example-org", project: "My Scrum project", projectId: "p" },
      meId: ME,
      cards: linked,
    });
    const total =
      calls.query +
      calls.count +
      calls.batches.length +
      Object.values(pr).reduce((a, b) => a + b, 0);
    // Pinned before any 018 change; the breakdown is printed on failure.
    expect({
      query: calls.query,
      count: calls.count,
      batches: calls.batches.length,
      ...pr,
      total,
    }).toEqual({
      query: 1,
      count: 1,
      batches: 3,
      list: 3,
      byId: 0,
      evaluations: 9,
      threads: 9,
      iterations: 0,
      // Before canvas v208 (links of the PRs' own): links 0, total 26.
      links: 9,
      // 020 FR-012: + 1 branch-stats read: the fixture has one repository and one target (main)
      // for all my active PRs. New pin: 35 + 1 = 36.
      stats: 1,
      total: 36,
    });
    // Canvas v208: the linked work items are read up front only for the ids no card holds. Here every
    // linked id is a card of the list: +0 requests (the total stays 26); one missing id: +1 batch.
    const linkedReads = { n: 0 };
    const linkedItems = new LinkedItemsStore({
      read: async () => {
        linkedReads.n++;
        return [];
      },
    });
    const facts = prs.value;
    const ids = [
      ...(facts.mine.status === "known" ? facts.mine.value : []),
      ...(facts.linked.status === "known" ? Object.values(facts.linked.value) : []),
    ].flatMap((p) => p.workItemIds);
    expect(ids.length).toBeGreaterThan(0);
    await linkedItems.readUpFront("example-org", ids, new Set(cards.map((c) => c.id)));
    expect(linkedReads.n).toBe(0);
    await linkedItems.readUpFront(
      "example-org",
      [...ids, 999_001, 999_002],
      new Set(cards.map((c) => c.id)),
    );
    expect(linkedReads.n).toBe(1);
    // FR-009: the threads alone are read again after the TTL, while the PRs tab is visible.
    const again = (now: number) => {
      const before = { ...pr };
      clock = Date.parse("2026-11-15T20:00:00Z") + now;
      return async () => {
        await prs.refresh({
          connection: { org: "example-org", project: "My Scrum project", projectId: "p" },
          meId: ME,
          cards: linked,
          prsTabVisible: true,
        });
        return {
          threads: pr.threads - before.threads,
          evaluations: pr.evaluations - before.evaluations,
          byId: pr.byId - before.byId,
          iterations: pr.iterations - before.iterations,
          links: pr.links - before.links,
          stats: pr.stats - before.stats,
        };
      };
    };
    // Six of the nine PRs have an evaluation still running in the recording: after 60 s only their
    // evaluations are read again (008 FR-003; 019b: the threads are no longer read with them).
    // One of the seven PRs with a pending evaluation is a draft: it is not polled, so it is read by
    // key only. After the TTL with the tab shown: one thread per PR (9) and 8 evaluations, the six
    // polled ones (already due) and the two settled ones, now past 10 minutes.
    expect(await again(5 * 60_000)()).toEqual({
      threads: 0,
      evaluations: 6,
      byId: 0,
      iterations: 0,
      links: 0, // the PRs did not change: their links are kept
      stats: 0, // no source commit moved, and the TTL is not over: 0 more
    });
    expect(await again(10 * 60_000)()).toEqual({
      threads: 9,
      evaluations: 8,
      byId: 0,
      iterations: 0,
      links: 0, // the PRs did not change: their links are kept
      stats: 1, // the pair, again after 10 minutes with the tab shown
    });
    // The tab shown (rereadStale): the threads and settled evaluations past the TTL, no poll, no list.
    const shownAt = async (now: number) => {
      const before = { ...pr };
      clock = Date.parse("2026-11-15T20:00:00Z") + now;
      await prs.rereadStale();
      return Object.fromEntries(
        Object.entries(pr).map(([k, v]) => [k, v - before[k as keyof typeof pr]]),
      );
    };
    // The refresh at 10 min read every thread; 5 min later they are fresh.
    expect(await shownAt(15 * 60_000)).toEqual({
      list: 0,
      byId: 0,
      evaluations: 0,
      threads: 0,
      iterations: 0,
      links: 0,
      stats: 0,
    });
    expect(await shownAt(25 * 60_000)).toEqual({
      list: 0,
      byId: 0,
      evaluations: 2, // the settled ones; the pending ones are polled by refresh only
      threads: 9,
      iterations: 0,
      links: 0,
      stats: 1,
    });
  });

  describe("request costs of the keyed parts (019b FR-007)", () => {
    const T0 = Date.parse("2026-11-15T20:00:00Z");
    const open = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        id: i + 1,
        status: "active",
        comments: [{ commentType: "text" }],
      }));
    function rig() {
      const all = recordedAnswers("scrum");
      let active = all.filter((p) => p.status === "active");
      let clock = T0;
      let unresolved = new Map<number, number>();
      const n = { evaluations: [] as number[], threads: [] as number[] };
      const prs = new PullRequestStore({
        list: async (_o, _p, c) => (c.status === "active" ? active : []),
        byId: async (_o, id) => all.find((p) => p.pullRequestId === id)!,
        evaluations: async (_o, _p, _pid, id) => {
          n.evaluations.push(id);
          // Settled, so only keys and ages move the reads (the running ones poll every 60 s).
          return recordedEvaluations("scrum", id).map((e) =>
            e.status === "running" || e.status === "queued" ? { ...e, status: "approved" } : e,
          );
        },
        threads: async (_o, _r, id) => {
          n.threads.push(id);
          return open(unresolved.get(id) ?? 0) as never;
        },
        iterations: async () => [],
        now: () => clock,
      });
      const refresh = async (tab: boolean) => {
        n.evaluations.length = 0;
        n.threads.length = 0;
        await prs.refresh({
          connection: { org: "example-org", project: "My Scrum project", projectId: "p" },
          meId: ME,
          cards: [
            {
              id: 1,
              pullRequestRefs: active.map((p) => ({
                repoId: p.repository.id,
                id: p.pullRequestId,
              })),
            },
          ],
          prsTabVisible: tab,
        });
      };
      return {
        n,
        refresh,
        shown: () => active.length,
        at: (ms: number) => (clock = T0 + ms),
        setUnresolved: (id: number, count: number) => unresolved.set(id, count),
        moveTarget: (id: number) => {
          active = active.map((p) =>
            p.pullRequestId === id
              ? { ...p, lastMergeTargetCommit: { commitId: "moved-target-commit" } }
              : p,
          );
        },
        firstId: () => active[0]!.pullRequestId,
      };
    }

    it("a moved target commit costs exactly one evaluation read, no thread", async () => {
      const r = rig();
      await r.refresh(false);
      expect(r.n.evaluations).toHaveLength(r.shown());
      r.at(60_000);
      r.moveTarget(r.firstId());
      await r.refresh(false);
      expect(r.n).toEqual({ evaluations: [r.firstId()], threads: [] });
    });

    it("a changed unresolved count (a thread re-read) costs one evaluation read for that PR", async () => {
      const r = rig();
      await r.refresh(true);
      r.setUnresolved(r.firstId(), 2);
      r.at(10 * 60_000);
      await r.refresh(true);
      // Every thread is past the TTL; the settled evaluations too, but the first PR's key moved too.
      expect(r.n.threads).toHaveLength(r.shown());
      expect(r.n.evaluations.filter((id) => id === r.firstId())).toHaveLength(1);
      expect(r.n.evaluations.length).toBeLessThanOrEqual(r.shown());
    });

    it("hidden: no age re-read; shown: at most one evaluation and one thread per PR per 10 minutes", async () => {
      const r = rig();
      await r.refresh(false);
      r.at(30 * 60_000);
      await r.refresh(false);
      expect(r.n).toEqual({ evaluations: [], threads: [] });
      r.at(40 * 60_000);
      await r.refresh(true);
      expect(r.n.evaluations).toHaveLength(r.shown());
      expect(r.n.threads).toHaveLength(r.shown());
      r.at(45 * 60_000);
      await r.refresh(true);
      expect(r.n).toEqual({ evaluations: [], threads: [] });
    });
  });

  it("an unchanged second refresh reads no policy evaluation (019b SC-001)", async () => {
    const all = recordedAnswers("scrum");
    const active = all.filter((p) => p.status === "active");
    let evaluations = 0;
    const clock = Date.parse("2026-11-15T20:00:00Z");
    const prs = new PullRequestStore({
      list: async (_o, _p, c) => (c.status === "active" ? active : []),
      byId: async (_o, id) => all.find((p) => p.pullRequestId === id)!,
      evaluations: async (_o, _p, _pid, id) => {
        evaluations++;
        // Settled: a running evaluation is read again after 60 s by design (008 FR-003).
        return recordedEvaluations("scrum", id).map((e) =>
          e.status === "running" || e.status === "queued" ? { ...e, status: "approved" } : e,
        );
      },
      threads: async (_o, _r, id) => recordedThreads("scrum", id),
      iterations: async () => [],
      now: () => clock,
    });
    const input = {
      connection: { org: "example-org", project: "My Scrum project", projectId: "p" },
      meId: ME,
      cards: [
        {
          id: 1,
          pullRequestRefs: active.map((p) => ({ repoId: p.repository.id, id: p.pullRequestId })),
        },
      ],
    };
    await prs.refresh(input);
    expect(evaluations).toBeGreaterThan(0);
    const first = evaluations;
    await prs.refresh(input);
    expect(evaluations - first).toBe(0);
  });
});

// Retry reads the store of one failed source (019 FR-011): what it costs on the scrum budget fixture,
// measured with the real stores through SidebarFacts.retry.
describe("the cost of a Retry (019 FR-011)", () => {
  const T0 = Date.parse("2026-11-15T20:00:00Z");
  const all = recordedAnswers("scrum");
  const active = all.filter((p) => p.status === "active");
  const done = all.filter((p) => p.status === "completed");
  const refs = active.map((p) => ({ repoId: p.repository.id, id: p.pullRequestId }));
  const cards = [
    {
      id: 1,
      pullRequestRefs: refs,
      branchRefs: [{ repoId: active[0]!.repository.id, branch: "x" }],
    },
  ];
  const conn = { org: "example-org", project: "My Scrum project", projectId: "p" };

  /** The real PR and branch stores behind a SidebarFacts, with a counter per endpoint. */
  function rig() {
    let clock = T0;
    const fail = { active: false, completed: false, refs: undefined as unknown };
    const n = {
      list: 0,
      byId: 0,
      evaluations: 0,
      threads: 0,
      iterations: 0,
      refs: 0,
      repos: 0,
      policies: 0,
    };
    const prs = new PullRequestStore({
      list: async (_o, _p, c) => {
        n.list++;
        if (c.status === "active") {
          if (fail.active) throw new AzdoError("http", "boom", 500);
          return active;
        }
        if (fail.completed) throw new AzdoError("http", "boom", 500);
        return c.reviewerId ? [] : done.filter((p) => p.createdBy.id === c.creatorId);
      },
      byId: async (_o, id) => {
        n.byId++;
        return all.find((p) => p.pullRequestId === id)!;
      },
      evaluations: async (_o, _p, _pid, id) => {
        n.evaluations++;
        return recordedEvaluations("scrum", id);
      },
      threads: async (_o, _r, id) => {
        n.threads++;
        return recordedThreads("scrum", id);
      },
      iterations: async () => {
        n.iterations++;
        return [];
      },
      now: () => clock,
    });
    const branches = new BranchStore({
      refs: async () => {
        n.refs++;
        if (fail.refs) throw fail.refs;
        return { refs: [], complete: true };
      },
      repositories: async () => {
        n.repos++;
        return [];
      },
      policies: async () => {
        n.policies++;
        return [];
      },
      now: () => clock,
    });
    // What the sidebar was last told, to check the facts report failed before a Retry.
    const told: {
      pr?: PullRequestFacts;
      reviews?: ReviewFacts;
      branches?: BranchFacts;
    } = {};
    const sidebar = {
      setPullRequestFacts: (f: PullRequestFacts) => (told.pr = f),
      setReviewFacts: (f: ReviewFacts) => (told.reviews = f),
      setBranchFacts: (f: BranchFacts) => (told.branches = f),
    };
    const facts = new SidebarFacts({
      prs,
      branches,
      sidebar,
      context: () => ({ connection: conn, meId: ME, cards, git: { kind: "none" } }),
      visible: () => true,
      every: () => ({ dispose() {} }),
      now: () => clock,
    });
    const counted = async (run: () => Promise<void>) => {
      const before = { ...n };
      await run();
      const d = Object.fromEntries(
        Object.entries(n).map(([k, v]) => [k, v - before[k as keyof typeof n]]),
      ) as typeof n;
      return { ...d, total: Object.values(d).reduce((a, b) => a + b, 0) };
    };
    return { facts, fail, counted, told, at: (ms: number) => (clock = T0 + ms) };
  }

  /** The per-endpoint counts of a read, zero where not named, with their total. */
  const cost = (
    c: Partial<
      Record<
        "list" | "byId" | "evaluations" | "threads" | "iterations" | "refs" | "repos" | "policies",
        number
      >
    >,
  ) => {
    const full = {
      list: 0,
      byId: 0,
      evaluations: 0,
      threads: 0,
      iterations: 0,
      refs: 0,
      repos: 0,
      policies: 0,
      ...c,
    };
    return { ...full, total: Object.values(full).reduce((a, b) => a + b, 0) };
  };
  /** The sidebar was told the source failed: what the Now tab draws as "Couldn't load". */
  const reportsFailed = (r: ReturnType<typeof rig>, src: "reviews" | "pullRequests") =>
    src === "reviews" ? r.told.reviews?.waiting.status : r.told.pr?.mine.status; // the linked PRs stay known from the last read
  const FAILED = () => "failed";

  // Cold: the first read failed, nothing is held. The list(s), then all nine details.
  it.each(["reviews", "pullRequests"] as const)(
    "%s: cold, only the active list failed on the first read",
    async (src) => {
      const r = rig();
      r.fail.active = true;
      await r.facts.refresh();
      r.fail.active = false;
      expect(reportsFailed(r, src)).toEqual(FAILED());
      // The completed lists were read by the first read: one list, nine evaluations, nine threads.
      expect(await r.counted(() => r.facts.retry(src))).toEqual(
        cost({ list: 1, evaluations: 9, threads: 9 }),
      );
    },
  );
  it.each(["reviews", "pullRequests"] as const)(
    "%s: cold, all three lists failed on the first read",
    async (src) => {
      const r = rig();
      r.fail.active = r.fail.completed = true;
      await r.facts.refresh();
      r.fail.active = r.fail.completed = false;
      expect(reportsFailed(r, src)).toEqual(FAILED());
      // Three lists and the nine details: nothing was held to reuse.
      expect(await r.counted(() => r.facts.retry(src))).toEqual(
        cost({ list: 3, evaluations: 9, threads: 9 }),
      );
    },
  );
  // Warm: the details were read at +0, the active list failed at +1 s. The held details are kept (not
  // shown), so the retry reads the list and only the details that are due. Measured, not chosen: a
  // running evaluation is read again from 60 s on (6 of the 9 PRs run on this fixture), and past
  // 10 minutes the two completed lists are read again too. The threads are not (PRs tab hidden).
  it.each([
    ["reviews", 30_000, cost({ list: 1 })],
    ["reviews", 90_000, cost({ list: 1, evaluations: 6 })],
    ["reviews", 11 * 60_000, cost({ list: 3, evaluations: 6 })],
    ["pullRequests", 30_000, cost({ list: 1 })],
    ["pullRequests", 90_000, cost({ list: 1, evaluations: 6 })],
    ["pullRequests", 11 * 60_000, cost({ list: 3, evaluations: 6 })],
  ] as const)("%s: warm, later active read failed, retry at +%i ms", async (src, later, want) => {
    const r = rig();
    await r.facts.refresh();
    r.at(1000);
    r.fail.active = true;
    await r.facts.refresh();
    r.fail.active = false;
    // Constitution II: the failed list shows as failed before the retry, held details or not.
    expect(reportsFailed(r, src)).toEqual(FAILED());
    r.at(later);
    expect(await r.counted(() => r.facts.retry(src))).toEqual(want);
    // And the retry answered: no longer failed.
    expect(reportsFailed(r, src)).not.toEqual(FAILED());
  });
  it("branches: transient, lasting and mine-failed", async () => {
    const t = rig();
    t.fail.refs = new AzdoError("http", "boom", 500);
    await t.facts.refresh();
    t.fail.refs = undefined;
    // Not cached: the retry reads the refs again, and nothing else.
    expect(await t.counted(() => t.facts.retry("branches"))).toEqual(cost({ refs: 1 }));
    const l = rig();
    l.fail.refs = new AzdoError("http", "no", 403);
    await l.facts.refresh();
    l.fail.refs = undefined;
    // A 403 is cached as the answer for a cycle: it makes no refs request until the cache expires.
    expect((await l.counted(() => l.facts.refresh())).refs).toBe(0);
    // A Retry asks again, the refused repository only (the click is the user's word that it may differ).
    expect(await l.counted(() => l.facts.retry("branches"))).toEqual(cost({ refs: 1 }));
    const m = rig();
    m.fail.active = true;
    await m.facts.refresh();
    // The refs answered in the first read are cached for 10 minutes: no request.
    expect(await m.counted(() => m.facts.retry("branches"))).toEqual(cost({}));
    m.at(3_600_000);
    expect(await m.counted(() => m.facts.retry("branches"))).toEqual(cost({ refs: 1 }));
  });
});
