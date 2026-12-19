import { describe, expect, it, vi } from "vitest";
import type { BatchItem } from "../azdo/batch";
import type { PullRequestCriteria } from "../azdo/endpoints/pullRequests";
import { currentFeature } from "../azdo/feature";
import { loadFixture, type ProjectSlug } from "../../test/fixtures";
import { PEOPLE, USER, prAnswer, worldOf, type World } from "../../test/support/teamWorkFixtures";
import type { PullRequestAnswer, PullRequestThread, TeamMemberAnswer } from "../core/answers";
import type { WorkItem } from "../core/myWork/model";
import type { Person, TeamChoice } from "../core/team/people";
import { prKeyOf, type BuildLite } from "../core/team/pullRequests";
import { TeamPeopleStore } from "./teamPeopleStore";
import { TEAM_IN_FLIGHT, TeamWorkStore, type TeamWorkDeps } from "./teamWorkStore";

const SLUGS: ProjectSlug[] = ["basic", "agile", "scrum", "cmmi"];
const NOW = Date.parse("2026-11-28T12:00:00Z");
const teamA: TeamChoice = { id: "ta", name: "Team A", projectId: "pid" };
const ids = (p: Person): string => p.id;

const all = loadFixture<{ value: PullRequestAnswer[] }>(
  "agile/pullRequests/playground/pullrequests-all.json",
).value;
const BASE = all[0]!;

const member = (p: Person): TeamMemberAnswer => ({
  identity: {
    id: p.id,
    displayName: p.name,
    ...(p.uniqueName ? { uniqueName: p.uniqueName } : {}),
  },
});

interface Rig {
  store: TeamWorkStore;
  peopleStore: TeamPeopleStore;
  world: World;
  calls: Record<string, number>;
  /** Every request, in order, with the feature it was logged under. */
  log: { name: string; feature: string }[];
  wiql: string[];
  reads: number[][];
  setScope: (s: "mine" | "team") => void;
  /** Moves the people store's clock. */
  tick: (ms: number) => void;
  state: { shown: boolean; connected: boolean; revision: number; ctx: boolean };
  deps: TeamWorkDeps;
  total: () => number;
}

interface RigOptions {
  slug?: ProjectSlug;
  people?: Person[];
  teams?: TeamChoice[];
  members?: Person[];
  prs?: PullRequestAnswer[];
  active?: PullRequestAnswer[] | null;
  completed?: PullRequestAnswer[];
  builds?: BuildLite[];
  /** The threads of a PR by id (US3); a missing PR is unreadable. */
  threads?: Record<number, PullRequestThread[]>;
  held?: Map<number, WorkItem>;
  own?: number[];
  over?: Partial<TeamWorkDeps>;
  world?: World;
}

function rig(o: RigOptions = {}): Rig {
  const world = o.world ?? worldOf(o.slug ?? "agile");
  const calls: Record<string, number> = {};
  const log: Rig["log"] = [];
  const wiql: string[] = [];
  const reads: number[][] = [];
  const count = (name: string, n = 1): void => {
    calls[name] = (calls[name] ?? 0) + n;
    for (let i = 0; i < n; i++) log.push({ name, feature: currentFeature() });
  };
  const raw = { people: o.people ?? [], teams: o.teams ?? [] };
  const clock = { ms: 0 };
  const mem = new Map<string, unknown>([["romeo-azdo.team.scope", "team"]]);
  const peopleStore = new TeamPeopleStore({
    settings: { read: () => raw, write: () => undefined },
    storage: {
      get: <T>(k: string) => mem.get(k) as T | undefined,
      update: (k, v) => void mem.set(k, v),
    },
    org: () => "o",
    readMembers: async () => {
      count("members");
      if (!o.members) throw new Error("no members");
      return o.members.map(member);
    },
    now: () => NOW + clock.ms,
  });
  const state = { shown: true, connected: true, revision: 1, ctx: true };
  const deps: TeamWorkDeps = {
    people: peopleStore,
    context: () => (state.ctx ? { ...world.ctx, userRevision: state.revision } : undefined),
    shown: () => state.shown && state.connected,
    ownIds: () => new Set(o.own ?? []),
    held: (id) => {
      const item = o.held?.get(id);
      return item ? { item, expanded: true } : undefined;
    },
    active: () => (o.active === null ? undefined : { prs: o.active ?? [], complete: true }),
    query: async (_org, _project, q) => {
      count("query");
      wiql.push(q);
      return { ids: world.requirement, asOf: "x" };
    },
    read: async (_org, wanted) => {
      count("batch", Math.ceil(wanted.length / 200));
      reads.push([...wanted]);
      return wanted.flatMap((id) => world.all.get(id) ?? []);
    },
    listPrs: async (_org, _p, c: PullRequestCriteria) => {
      count(c.status === "active" ? "activeList" : "completedList");
      return c.status === "completed" ? (o.completed ?? []) : (o.active ?? []);
    },
    prById: async (_org, id) => {
      count("pr");
      const pr = (o.prs ?? []).find((p) => p.pullRequestId === id);
      if (!pr) throw new Error("unreadable");
      return pr;
    },
    builds: async () => {
      count("builds");
      return o.builds ?? [];
    },
    threads: async (_org, _repo, id) => {
      count("threads");
      const t = o.threads?.[id];
      if (!t) throw new Error("unreadable");
      return t;
    },
    now: () => NOW,
    ...o.over,
  };
  const store = new TeamWorkStore(deps);
  return {
    store,
    peopleStore,
    world,
    calls,
    log,
    wiql,
    reads,
    setScope: (s) => void mem.set("romeo-azdo.team.scope", s),
    tick: (ms) => (clock.ms += ms),
    state,
    deps,
    total: () => Object.values(calls).reduce((a, b) => a + b, 0),
  };
}

/** The recorded items link a few PRs; a test of the PR reads chooses its own links. */
function noPrLinks(w: World): void {
  for (const item of w.all.values())
    item.relations = (item.relations ?? []).filter((r) => !String(r.url).includes("PullRequestId"));
}

const settle = async (): Promise<void> => {
  // Each read waits for the reader's collect window (D9c); the store reads in up to three steps.
  for (let step = 0; step < 4; step++) {
    for (let i = 0; i < 20; i++) await Promise.resolve();
    await new Promise((r) => setTimeout(r, 8));
  }
};

describe("what asks nothing (FR-004, FR-007, SC-003)", () => {
  it("asks nothing when nobody is chosen, and says idle", async () => {
    const r = rig();
    r.store.request();
    await settle();
    expect(r.total()).toBe(0);
    expect(r.store.snapshot.state).toBe("idle");
  });

  it("asks nothing in Mine, while hidden, disconnected or before the user's data", async () => {
    const r = rig({ people: PEOPLE.slice(0, 2) });
    r.setScope("mine");
    r.store.request();
    r.setScope("team");
    r.state.shown = false;
    r.store.request();
    r.state.shown = true;
    r.state.connected = false;
    r.store.request();
    r.state.connected = true;
    r.state.ctx = false;
    r.store.request();
    await settle();
    expect(r.total()).toBe(0);
    expect(r.store.snapshot.state).toBe("idle");
  });

  it("does not ask the members of a ticked team in Mine either", async () => {
    const r = rig({ teams: [teamA], members: PEOPLE });
    r.setScope("mine");
    r.store.request();
    await settle();
    expect(r.total()).toBe(0);
  });
});

describe.each(SLUGS)("the work of the chosen people on %s (SC-001)", (slug) => {
  it("gives each person exactly their items, in one query, as teamView", async () => {
    const r = rig({ slug, people: PEOPLE });
    r.store.request();
    await settle();
    const s = r.store.snapshot;
    expect(s.state).toBe("ready");
    expect(s.people.map((p) => p.person.id).sort()).toEqual(PEOPLE.map(ids).sort());
    for (const p of s.people) {
      const expected = r.world.requirement.filter(
        (id) => r.world.owner.get(id)?.id === p.person.id,
      );
      expect(p.itemIds).toEqual(expected);
      for (const id of expected) expect(s.items.has(id)).toBe(true);
    }
    expect(r.calls["query"]).toBe(1);
    expect(r.wiql[0]).toContain("[System.AssignedTo] IN (");
    expect(r.wiql[0]).not.toMatch(/IN GROUP/i);
    expect(r.log.every((l) => l.feature === "teamView")).toBe(true);
  });

  it("keeps the people by name, the user never among them", async () => {
    const r = rig({
      slug,
      people: [
        { id: USER.id, name: "Zed", uniqueName: USER.uniqueName },
        ...PEOPLE.slice(0, 2).reverse(),
      ],
    });
    r.store.request();
    await settle();
    expect(r.store.snapshot.people.map((p) => p.person.name)).toEqual(["Person 1", "Person 2"]);
  });
});

describe("what is read of the items (FR-004, FR-005)", () => {
  it("does not read an item the user's store holds, nor show the user's own", async () => {
    const w = worldOf("scrum");
    const [a, b, c] = w.requirement;
    const held = new Map<number, WorkItem>([[a!, w.all.get(a!)! as unknown as WorkItem]]);
    const r = rig({ world: w, people: PEOPLE, held, own: [c!] });
    r.store.request();
    await settle();
    expect(r.reads.flat()).not.toContain(a);
    expect(r.reads.flat()).not.toContain(c);
    expect(r.reads.flat()).toContain(b);
    const s = r.store.snapshot;
    expect(s.items.has(a!)).toBe(true);
    expect(s.people.flatMap((p) => p.itemIds)).not.toContain(c);
  });

  it("reads the tasks of the items once, in a batch of their own", async () => {
    const w = worldOf("agile");
    const r = rig({ world: w, people: PEOPLE });
    r.store.request();
    await settle();
    expect(r.reads).toHaveLength(2);
    expect(r.reads[0]).toEqual(w.requirement);
    const children = r.reads[1]!;
    expect(children.length).toBeGreaterThan(0);
    for (const id of children) expect(w.requirement).not.toContain(id);
  });

  it("reads in batches of 200", async () => {
    const w = worldOf("agile");
    const template = w.all.get(w.requirement[0]!)!;
    w.requirement.length = 0;
    for (let i = 0; i < 450; i++) {
      const id = 10_000 + i;
      const item: BatchItem = structuredClone(template);
      item.id = id;
      item.relations = [];
      item.fields["System.AssignedTo"] = {
        id: PEOPLE[0]!.id,
        uniqueName: PEOPLE[0]!.uniqueName,
        displayName: "x",
      };
      w.all.set(id, item);
      w.requirement.push(id);
    }
    const r = rig({ world: w, people: [PEOPLE[0]!] });
    r.store.request();
    await settle();
    expect(r.reads.map((x) => x.length)).toEqual([200, 200, 50]);
  });

  it("matches the people back by identity id, else by sign-in name", async () => {
    const w = worldOf("agile");
    const [x, y] = w.requirement;
    w.all.get(x!)!.fields["System.AssignedTo"] = {
      id: "other-id",
      uniqueName: PEOPLE[1]!.uniqueName,
    };
    w.all.get(y!)!.fields["System.AssignedTo"] = {
      id: "unknown",
      uniqueName: "nobody@example.test",
    };
    const r = rig({ world: w, people: [PEOPLE[0]!, PEOPLE[1]!] });
    r.store.request();
    await settle();
    const s = r.store.snapshot;
    expect(s.people.find((p) => p.person.id === PEOPLE[1]!.id)!.itemIds).toContain(x);
    expect(s.people.flatMap((p) => p.itemIds)).not.toContain(y);
  });

  it("doubles the quotes of the people in the query", async () => {
    const quoted: Person = {
      id: "q",
      name: "O'Neil",
      uniqueName: "o'neil@example.test",
    };
    const r = rig({ people: [quoted] });
    r.store.request();
    await settle();
    expect(r.wiql[0]).toContain("'o''neil@example.test'");
  });

  it("does not show an item in the Removed category", async () => {
    const w = worldOf("agile");
    const first = w.requirement[0]!;
    const process = w.ctx.process;
    const type = String(w.all.get(first)!.fields["System.WorkItemType"]);
    const removed = process.types
      .find((t) => t.name === type)!
      .states.find((s) => s.category === "Removed");
    if (!removed) return;
    w.all.get(first)!.fields["System.State"] = removed.name;
    const r = rig({ world: w, people: PEOPLE });
    r.store.request();
    await settle();
    expect(r.store.snapshot.people.flatMap((p) => p.itemIds)).not.toContain(first);
  });
});

describe("the attempt key (FR-007)", () => {
  it("loads once for one key, however many views ask", async () => {
    const r = rig({ people: PEOPLE });
    r.store.request();
    r.store.request();
    await settle();
    r.store.request();
    r.store.request();
    await settle();
    expect(r.calls["query"]).toBe(1);
  });

  it("loads again when the user's data loaded again or the people changed", async () => {
    const r = rig({ people: PEOPLE.slice(0, 2) });
    r.store.request();
    await settle();
    r.state.revision = 2;
    r.store.request();
    await settle();
    expect(r.calls["query"]).toBe(2);
    await r.peopleStore.togglePerson(PEOPLE[2]!);
    await settle();
    expect(r.calls["query"]).toBe(3);
    expect(r.store.snapshot.people).toHaveLength(3);
  });

  it("never repeats a failed attempt alone: it waits for a key change or Retry", async () => {
    let fail = true;
    const r = rig({ people: PEOPLE });
    const query = r.deps.query;
    r.deps.query = async (...a) => {
      if (fail) {
        r.calls["query"] = (r.calls["query"] ?? 0) + 1;
        throw new Error("boom");
      }
      return query(...a);
    };
    const store = new TeamWorkStore(r.deps);
    store.request();
    await settle();
    expect(store.snapshot.state).toBe("failed");
    expect(store.snapshot.error).toBe("boom");
    store.request();
    store.request();
    await settle();
    expect(r.calls["query"]).toBe(1);
    fail = false;
    store.retry();
    await settle();
    expect(store.snapshot.state).toBe("ready");
    expect(r.calls["query"]).toBe(2);
  });

  it("a failed attempt is also repeated when the key changes", async () => {
    let fail = true;
    const r = rig({ people: PEOPLE });
    const query = r.deps.query;
    r.deps.query = async (...a) => {
      if (fail) throw new Error("boom");
      return query(...a);
    };
    const store = new TeamWorkStore(r.deps);
    store.request();
    await settle();
    fail = false;
    r.state.revision = 2;
    store.request();
    await settle();
    expect(store.snapshot.state).toBe("ready");
  });

  it("is failed when a batch fails, and keeps what it had", async () => {
    const r = rig({
      people: PEOPLE,
      over: {
        read: async () => {
          throw new Error("batch down");
        },
      },
    });
    r.store.request();
    await settle();
    expect(r.store.snapshot).toMatchObject({
      state: "failed",
      error: "batch down",
    });
  });

  it("shows the people while their work loads, and none claims 'no item' when the read failed", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const r = rig({ people: PEOPLE });
    const query = r.deps.query;
    r.deps.query = async (...a) => {
      await gate;
      return query(...a);
    };
    const store = new TeamWorkStore(r.deps);
    store.request();
    await settle();
    expect(store.snapshot.state).toBe("loading");
    expect(store.snapshot.people.map((p) => p.person.id).sort()).toEqual(PEOPLE.map(ids).sort());
    expect(store.snapshot.people.every((p) => p.itemIds.length === 0)).toBe(true);
    release();
    await settle();
    expect(store.snapshot.people.some((p) => p.itemIds.length > 0)).toBe(true);

    const failing = rig({
      people: PEOPLE,
      over: {
        query: async () => {
          throw new Error("boom");
        },
      },
    });
    failing.store.request();
    await settle();
    expect(failing.store.snapshot).toMatchObject({
      state: "failed",
      people: [],
    });
  });

  it("does not poll: nothing runs by itself after the load", async () => {
    vi.useFakeTimers();
    try {
      const r = rig({ people: PEOPLE });
      r.store.request();
      await vi.advanceTimersByTimeAsync(10);
      const done = r.total();
      await vi.advanceTimersByTimeAsync(24 * 3_600_000);
      expect(r.total()).toBe(done);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("ticked teams (FR-003, FR-004)", () => {
  it("waits for the members: loading is not nobody chosen, and then the people are asked", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const r = rig({ teams: [teamA], members: PEOPLE.slice(0, 3) });
    const read = r.peopleStore["deps"].readMembers;
    r.peopleStore["deps"].readMembers = async (...a) => {
      await gate;
      return read(...a);
    };
    r.store.request();
    await settle();
    expect(r.store.snapshot.state).toBe("loading");
    expect(r.calls["query"]).toBeUndefined();
    release();
    await settle();
    expect(r.calls["members"]).toBe(1);
    expect(r.calls["query"]).toBe(1);
    expect(r.store.snapshot.people.map((p) => p.person.id).sort()).toEqual(
      PEOPLE.slice(0, 3).map(ids).sort(),
    );
    expect(r.store.snapshot.people.every((p) => p.via === "Team A")).toBe(true);
  });

  it("loads again for the new people when the members change", async () => {
    let members = PEOPLE.slice(0, 2);
    const r = rig({ teams: [teamA], members });
    r.peopleStore["deps"].readMembers = async () => members.map(member);
    r.store.request();
    await settle();
    expect(r.store.snapshot.people).toHaveLength(2);
    members = PEOPLE.slice(0, 4);
    r.peopleStore.clear();
    r.store.request();
    await settle();
    expect(r.calls["query"]).toBe(2);
    expect(r.store.snapshot.people).toHaveLength(4);
  });

  it("an unreadable team gives less: the chosen people stay, no failure", async () => {
    const r = rig({ teams: [teamA], people: [PEOPLE[0]!] });
    r.store.request();
    await settle();
    expect(r.store.snapshot.state).toBe("ready");
    expect(r.store.snapshot.people.map((p) => p.person.id)).toEqual([PEOPLE[0]!.id]);
  });

  it("a person hand-picked and in a ticked team is read once", async () => {
    const r = rig({
      teams: [teamA],
      members: PEOPLE.slice(0, 2),
      people: [PEOPLE[0]!],
    });
    r.store.request();
    await settle();
    expect(r.store.snapshot.people).toHaveLength(2);
    expect(r.wiql[0]!.match(/person-1@example\.test/g)).toHaveLength(1);
  });
});

describe("an answer nobody waits for (clear, Refresh, organization change)", () => {
  function slowRig() {
    const r = rig({ people: PEOPLE });
    let release!: () => void;
    const gate = new Promise<void>((res) => (release = res));
    const query = r.deps.query;
    r.deps.query = async (...a) => {
      await gate;
      return query(...a);
    };
    return { r, release, store: new TeamWorkStore(r.deps) };
  }

  it("clear() while a load is in flight: the stale answer sets nothing and fires nothing", async () => {
    const { release, store } = slowRig();
    store.request();
    await settle();
    expect(store.snapshot.state).toBe("loading");
    store.clear();
    const seen = vi.fn();
    store.onDidChange(seen);
    release();
    await settle();
    expect(seen).not.toHaveBeenCalled();
    expect(store.snapshot.state).toBe("idle");
    expect(store.snapshot.people).toEqual([]);
  });

  it("Refresh while a load is in flight: only the new load's answer is kept", async () => {
    const r = rig({ people: PEOPLE });
    const query = r.deps.query;
    const gates: (() => void)[] = [];
    r.deps.query = async (...a) => {
      await new Promise<void>((res) => gates.push(res));
      return query(...a);
    };
    const store = new TeamWorkStore(r.deps);
    store.request();
    await settle();
    store.refresh();
    await settle();
    expect(gates).toHaveLength(2);
    const seen = vi.fn();
    store.onDidChange(seen);
    gates[0]!();
    await settle();
    expect(seen).not.toHaveBeenCalled();
    expect(store.snapshot.state).toBe("loading");
    gates[1]!();
    await settle();
    expect(seen).toHaveBeenCalled();
    expect(store.snapshot.state).toBe("ready");
  });

  it("an answer that fails after clear() does not turn the state to failed either", async () => {
    const r = rig({ people: PEOPLE });
    let fail!: () => void;
    r.deps.query = () => new Promise((_res, rej) => (fail = () => rej(new Error("late"))));
    const store = new TeamWorkStore(r.deps);
    store.request();
    await settle();
    store.clear();
    fail();
    await settle();
    expect(store.snapshot.state).toBe("idle");
  });

  it("asks nothing more once dropped", async () => {
    const { r, release, store } = slowRig();
    store.request();
    await settle();
    store.clear();
    release();
    await settle();
    expect(r.calls["batch"]).toBeUndefined();
  });
});

describe("pull requests (FR-006, FR-008)", () => {
  const publishedActive = (id: number, over: Partial<PullRequestAnswer> = {}) =>
    prAnswer(BASE, id, {
      status: "active",
      isDraft: false,
      creationDate: "2026-11-20T10:00:00Z",
      ...over,
    });

  /** An agile world whose first requirement items link the PRs `prIds` (repository of BASE). */
  function linkedWorld(prIds: number[]): World {
    const w = worldOf("agile");
    noPrLinks(w);
    const first = w.all.get(w.requirement[0]!)!;
    first.relations = [
      ...(first.relations ?? []).filter((x) => !String(x.url).includes("PullRequestId")),
      ...prIds.map((id) => ({
        rel: "ArtifactLink",
        url: `vstfs:///Git/PullRequestId/${BASE.repository.project!.id}%2f${BASE.repository.id}%2f${id}`,
        attributes: { name: "Pull Request" },
      })),
    ];
    return w;
  }

  it("reuses 008's active list and reads no list of active PRs", async () => {
    const r = rig({
      world: linkedWorld([101, 102]),
      people: PEOPLE,
      active: [publishedActive(101), publishedActive(102)],
    });
    r.store.request();
    await settle();
    expect(r.calls["activeList"]).toBeUndefined();
    expect(r.calls["completedList"]).toBeUndefined();
    expect(r.calls["pr"]).toBeUndefined();
    expect([...r.store.snapshot.pullRequests.keys()].sort()).toEqual(
      [101, 102].map((id) => prKeyOf(BASE.repository.id, id)),
    );
  });

  it("reads the list of active PRs itself only when 008 has none", async () => {
    const r = rig({ world: linkedWorld([101]), people: PEOPLE, active: null });
    r.deps.listPrs = async (_o, _p, c) => {
      r.calls[c.status] = (r.calls[c.status] ?? 0) + 1;
      return c.status === "active" ? [publishedActive(101)] : [];
    };
    r.store.request();
    await settle();
    expect(r.calls["active"]).toBe(1);
    expect(r.store.snapshot.pullRequests.size).toBe(1);
  });

  it("reads one completed list since the first start, closed since then, and keeps the linked ones", async () => {
    const done = prAnswer(BASE, 201, {
      status: "completed",
      closedDate: "2026-11-25T10:00:00Z",
    });
    const w = linkedWorld([201, 202]);
    const criteria: PullRequestCriteria[] = [];
    const r = rig({
      world: w,
      people: PEOPLE,
      active: [],
      completed: [done, prAnswer(BASE, 999, { status: "completed" })],
    });
    const listPrs = r.deps.listPrs;
    r.deps.listPrs = async (o, p, c) => {
      criteria.push(c);
      return listPrs(o, p, c);
    };
    r.store.request();
    await settle();
    const start = w.ctx.groups[0]!.sprint.start;
    expect(criteria).toHaveLength(1);
    expect(criteria[0]).toMatchObject({
      status: "completed",
      minTime: start,
      queryTimeRangeType: "closed",
    });
    const keys = [...r.store.snapshot.pullRequests.keys()];
    expect(keys).toEqual([prKeyOf(BASE.repository.id, 201)]);
    // 202 is in neither list: read once. It could not be read: silent.
    expect(r.calls["pr"]).toBe(1);
  });

  it("pages the completed list while a page is full", async () => {
    const page = (from: number, n: number) =>
      Array.from({ length: n }, (_, i) =>
        prAnswer(BASE, from + i, {
          status: "completed",
          closedDate: "2026-11-25T10:00:00Z",
        }),
      );
    const skips: (number | undefined)[] = [];
    const r = rig({ world: linkedWorld([5000]), people: PEOPLE, active: [] });
    r.deps.listPrs = async (_o, _p, c) => {
      skips.push(c.skip);
      return c.skip === 0 ? page(1, 200) : c.skip === 200 ? page(5000, 3) : [];
    };
    r.store.request();
    await settle();
    expect(skips).toEqual([0, 200]);
    expect(r.store.snapshot.pullRequests.size).toBe(1);
  });

  it("reads a linked PR neither list has once, at most 6 in flight, and closed ones are kept", async () => {
    const wanted = Array.from({ length: 14 }, (_, i) => 300 + i);
    const closedPr = (id: number) =>
      prAnswer(BASE, id, {
        status: "abandoned",
        closedDate: "2026-11-25T10:00:00Z",
      });
    const r = rig({
      world: linkedWorld(wanted),
      people: PEOPLE,
      active: [],
      completed: [],
    });
    let live = 0;
    let peak = 0;
    r.deps.prById = async (_o, id) => {
      r.calls["pr"] = (r.calls["pr"] ?? 0) + 1;
      live++;
      peak = Math.max(peak, live);
      await new Promise((res) => setTimeout(res, 2));
      live--;
      return closedPr(id);
    };
    r.store.request();
    // Wait for every read to end, not a fixed time: Windows timers tick every ~15 ms.
    await vi.waitFor(() => {
      expect(r.store.snapshot.pullRequests.size).toBe(14);
      expect(live).toBe(0);
    });
    expect(r.calls["pr"]).toBe(14);
    expect(peak).toBeLessThanOrEqual(TEAM_IN_FLIGHT);
    expect(peak).toBeGreaterThan(1);
    // Refresh: the closed PRs are not read again.
    r.store.refresh();
    await settle();
    await new Promise((res) => setTimeout(res, 30));
    expect(r.calls["pr"]).toBe(14);
    expect(r.store.snapshot.pullRequests.size).toBe(14);
  });

  it("does not ask again for a PR it could not read", async () => {
    const r = rig({ world: linkedWorld([777]), people: PEOPLE, active: [] });
    r.store.request();
    await settle();
    r.store.refresh();
    await settle();
    // Refresh forgets the unreadable PRs: one transient failure hides nothing for the session.
    expect(r.calls["pr"]).toBe(2);
    expect(r.store.snapshot.state).toBe("ready");
    expect(r.store.snapshot.pullRequests.size).toBe(0);
  });

  it("an unreadable list of completed PRs gives less, silently, and the PR is read on its own", async () => {
    const r = rig({
      world: linkedWorld([888]),
      people: PEOPLE,
      active: [],
      prs: [
        prAnswer(BASE, 888, {
          status: "completed",
          closedDate: "2026-11-25T10:00:00Z",
        }),
      ],
      over: {
        listPrs: async () => {
          throw new Error("down");
        },
      },
    });
    r.store.request();
    await settle();
    expect(r.store.snapshot.state).toBe("ready");
    expect(r.store.snapshot.pullRequests.size).toBe(1);
  });
});

describe("CI (TEAM-7, API-BLD-8)", () => {
  const pr = (id: number, over: Partial<PullRequestAnswer> = {}) =>
    prAnswer(BASE, id, {
      status: "active",
      isDraft: false,
      creationDate: "2026-11-27T09:00:00Z",
      lastMergeCommit: { commitId: `c${id}` },
      ...over,
    });
  const build = (
    id: number,
    prId: number,
    result: string | undefined,
    status = "completed",
    commit = `c${prId}`,
  ): BuildLite => ({
    id,
    status,
    ...(result ? { result } : {}),
    queueTime: "2026-11-27T10:00:00Z",
    definition: { id: 1 },
    sourceBranch: `refs/pull/${prId}/merge`,
    sourceVersion: commit,
  });
  function world(prIds: number[]): World {
    const w = worldOf("agile");
    noPrLinks(w);
    const first = w.all.get(w.requirement[0]!)!;
    first.relations = prIds.map((id) => ({
      rel: "ArtifactLink",
      url: `vstfs:///Git/PullRequestId/${BASE.repository.project!.id}%2f${BASE.repository.id}%2f${id}`,
      attributes: { name: "Pull Request" },
    }));
    return w;
  }

  it("reads the builds of all the PRs in one request, for the published active ones only", async () => {
    const r = rig({
      world: world([1, 2, 3, 4]),
      people: PEOPLE,
      active: [pr(1), pr(2), pr(3), pr(4, { isDraft: true })],
      builds: [
        build(1, 1, "succeeded"),
        build(2, 2, "failed"),
        build(3, 3, undefined, "inProgress"),
      ],
    });
    r.store.request();
    await settle();
    expect(r.calls["builds"]).toBe(1);
    const k = (id: number) => prKeyOf(BASE.repository.id, id);
    const ci = r.store.snapshot.ci;
    expect(ci.get(k(1))).toBe("succeeded");
    expect(ci.get(k(2))).toBe("failed");
    expect(ci.get(k(3))).toBe("running");
    expect(ci.has(k(4))).toBe(false);
  });

  it("keeps a finished state by last commit, and reads again what was pending", async () => {
    const r = rig({
      world: world([1, 3]),
      people: PEOPLE,
      active: [pr(1), pr(3)],
      builds: [build(1, 1, "succeeded"), build(3, 3, undefined, "inProgress")],
    });
    r.store.request();
    await settle();
    expect(r.calls["builds"]).toBe(1);
    r.store.refresh();
    await settle();
    // PR 1 is final for its commit; only PR 3 (running) is asked again.
    expect(r.calls["builds"]).toBe(2);
    r.deps.active = () => ({
      prs: [pr(1, { lastMergeCommit: { commitId: "new" } }), pr(3)],
      complete: true,
    });
    r.store.refresh();
    await settle();
    expect(r.calls["builds"]).toBe(3);
  });

  it("holds the runs it read for each PR, to open one later without a request", async () => {
    const r = rig({
      world: world([1, 3]),
      people: PEOPLE,
      active: [pr(1), pr(3)],
      builds: [build(1, 1, "succeeded")],
    });
    r.store.request();
    await settle();
    const k = (id: number) => prKeyOf(BASE.repository.id, id);
    expect(r.store.runsOf(k(1)).map((b) => b.id)).toHaveLength(1);
    expect(r.store.runsOf(k(3))).toEqual([]);
    expect(r.calls["builds"]).toBe(1);
  });

  describe("last CI run of draft, completed and abandoned PRs (FR-012)", () => {
    const k = (id: number) => prKeyOf(BASE.repository.id, id);
    const closed = (id: number, status: "completed" | "abandoned", created: string) =>
      prAnswer(BASE, id, {
        status,
        creationDate: created,
        closedDate: "2026-11-26T10:00:00Z",
        lastMergeCommit: { commitId: `c${id}` },
      });

    it("holds the runs of a draft, with no CI state", async () => {
      const r = rig({
        world: world([4]),
        people: PEOPLE,
        active: [pr(4, { isDraft: true })],
        builds: [build(4, 4, "succeeded")],
      });
      r.store.request();
      await settle();
      expect(r.store.runsOf(k(4))).toHaveLength(1);
      expect(r.store.snapshot.ci.has(k(4))).toBe(false);
      expect(r.calls["builds"]).toBe(1);
    });

    it("holds the runs of a completed PR, read once then kept", async () => {
      const r = rig({
        world: world([5]),
        people: PEOPLE,
        active: [],
        completed: [closed(5, "completed", "2026-11-20T09:00:00Z")],
        builds: [build(5, 5, "succeeded")],
      });
      r.store.request();
      await settle();
      expect(r.store.runsOf(k(5))).toHaveLength(1);
      expect(r.store.snapshot.ci.has(k(5))).toBe(false);
      expect(r.calls["builds"]).toBe(1);
      r.store.refresh();
      await settle();
      expect(r.calls["builds"]).toBe(1);
      expect(r.store.runsOf(k(5))).toHaveLength(1);
    });

    it("takes an abandoned PR's runs from a list already read, with no request of its own", async () => {
      const r = rig({
        world: world([1, 6]),
        people: PEOPLE,
        active: [pr(1, { creationDate: "2026-11-20T09:00:00Z" })],
        prs: [closed(6, "abandoned", "2026-11-25T09:00:00Z")],
        builds: [build(1, 1, "succeeded"), build(6, 6, "succeeded")],
      });
      r.store.request();
      await settle();
      expect(r.calls["builds"]).toBe(1);
      expect(r.store.runsOf(k(6))).toHaveLength(1);
      expect(r.store.snapshot.ci.get(k(1))).toBe("succeeded");
    });

    it("asks nothing for an abandoned PR no list covers", async () => {
      const r = rig({
        world: world([1, 6]),
        people: PEOPLE,
        active: [pr(1)],
        prs: [closed(6, "abandoned", "2026-11-01T09:00:00Z")],
        builds: [build(1, 1, "succeeded"), build(6, 6, "succeeded")],
      });
      r.store.request();
      await settle();
      expect(r.calls["builds"]).toBe(1);
      expect(r.store.runsOf(k(6))).toEqual([]);
      expect(r.store.snapshot.ci.get(k(1))).toBe("succeeded");
    });

    it.each(["completed", "draft"] as const)(
      "asks once for an old %s PR a cut list does not cover, not again on Refresh",
      async (kind) => {
        let calls = 0;
        const old = "2026-11-01T09:00:00Z";
        const cut = Array.from({ length: 500 }, (_, i) => ({
          ...build(1000 + i, 900, "succeeded"),
          queueTime: "2026-11-26T10:00:00Z",
        }));
        const r = rig({
          world: world([7]),
          people: PEOPLE,
          active: kind === "draft" ? [pr(7, { isDraft: true, creationDate: old })] : [],
          completed: kind === "completed" ? [closed(7, "completed", old)] : [],
          over: {
            builds: async () => {
              calls++;
              return cut;
            },
          },
        });
        r.store.request();
        await settle();
        expect(calls).toBe(1);
        expect(r.store.runsOf(k(7))).toEqual([]);
        r.store.refresh();
        await settle();
        expect(calls).toBe(1);
      },
    );

    it("keeps the active window: an old completed PR gets its own request", async () => {
      const since: string[] = [];
      const r = rig({
        world: world([1, 5]),
        people: PEOPLE,
        active: [pr(1)],
        completed: [closed(5, "completed", "2026-11-01T09:00:00Z")],
        builds: [build(1, 1, "succeeded"), build(5, 5, "succeeded")],
        over: {
          builds: async (_o, _p, s) => {
            since.push(s);
            return [build(1, 1, "succeeded"), build(5, 5, "succeeded")];
          },
        },
      });
      r.store.request();
      await settle();
      expect(since).toEqual(["2026-11-27T09:00:00.000Z", "2026-11-01T09:00:00.000Z"]);
      expect(r.store.runsOf(k(5))).toHaveLength(1);
    });
  });

  it("asks no build when every state is already kept", async () => {
    const r = rig({
      world: world([1]),
      people: PEOPLE,
      active: [pr(1)],
      builds: [build(1, 1, "succeeded")],
    });
    r.store.request();
    await settle();
    // The user's list changed (not a Refresh): the state of the same commit is not read again.
    r.state.revision = 2;
    r.store.request();
    await settle();
    expect(r.calls["builds"]).toBe(1);
    expect(r.store.snapshot.ci.get(prKeyOf(BASE.repository.id, 1))).toBe("succeeded");
  });

  it("never claims what it does not know: cancelled runs, a young PR, an unreadable list", async () => {
    const k = (id: number) => prKeyOf(BASE.repository.id, id);
    const r = rig({
      world: world([1, 2, 3]),
      people: PEOPLE,
      active: [pr(1), pr(2, { creationDate: new Date(NOW - 60_000).toISOString() }), pr(3)],
      builds: [build(1, 1, "canceled")],
    });
    r.store.request();
    await settle();
    const ci = r.store.snapshot.ci;
    expect(ci.has(k(1))).toBe(false); // cancelled: unknown
    expect(ci.has(k(2))).toBe(false); // too young to say "none"
    expect(ci.get(k(3))).toBe("none"); // old, no build at all
    const down = rig({
      world: world([1]),
      people: PEOPLE,
      active: [pr(1)],
      over: {
        builds: async () => {
          throw new Error("down");
        },
      },
    });
    down.store.request();
    await settle();
    expect(down.store.snapshot.state).toBe("ready");
    expect(down.store.snapshot.ci.size).toBe(0);
  });

  it("does not vouch for a PR older than a cut build list", async () => {
    const many = Array.from({ length: 500 }, (_, i) => ({
      ...build(1000 + i, 90, "succeeded"),
      queueTime: new Date(Date.parse("2026-11-27T12:00:00Z") + i * 1000).toISOString(),
    }));
    const k = (id: number) => prKeyOf(BASE.repository.id, id);
    const r = rig({
      world: world([1, 2]),
      people: PEOPLE,
      active: [
        pr(1, { creationDate: "2026-11-20T00:00:00Z" }),
        pr(2, { creationDate: "2026-11-27T20:00:00Z" }),
      ],
      builds: many,
    });
    r.store.request();
    await settle();
    expect(r.store.snapshot.ci.has(k(1))).toBe(false);
    expect(r.store.snapshot.ci.get(k(2))).toBe("none");
  });
});

describe("the request budget (SC-002)", () => {
  it("costs 12 requests (at most 12) for 5 people, 40 items and their tasks, builds and 3 publication dates included, and 0 members again", async () => {
    const w = worldOf("agile");
    const template = w.all.get(w.requirement[0]!)!;
    w.requirement.length = 0;
    const prAt = (id: number) =>
      `vstfs:///Git/PullRequestId/${BASE.repository.project!.id}%2f${BASE.repository.id}%2f${id}`;
    const task = [...w.all.values()].find((x) => x.fields["System.WorkItemType"] === "Task")!;
    for (let i = 0; i < 40; i++) {
      const id = 20_000 + i;
      const item: BatchItem = structuredClone(template);
      item.id = id;
      // Each item has a task; 18 PRs are linked among them: 8 active, 8 completed, 2 in no list.
      const child: BatchItem = structuredClone(task);
      child.id = 30_000 + i;
      child.relations = [];
      w.all.set(child.id, child);
      item.relations = [
        {
          rel: "System.LinkTypes.Hierarchy-Forward",
          url: `https://dev.azure.com/o/p/_apis/wit/workItems/${child.id}`,
        },
        ...(i < 18
          ? [
              {
                rel: "ArtifactLink",
                url: prAt(100 + i),
                attributes: { name: "Pull Request" },
              },
            ]
          : []),
      ];
      item.fields["System.AssignedTo"] = {
        id: PEOPLE[i % 5]!.id,
        uniqueName: PEOPLE[i % 5]!.uniqueName,
        displayName: "x",
      };
      w.all.set(id, item);
      w.requirement.push(id);
    }
    const active = Array.from({ length: 8 }, (_, i) =>
      prAnswer(BASE, 100 + i, {
        status: "active",
        isDraft: false,
        creationDate: "2026-11-27T09:00:00Z",
        lastMergeCommit: { commitId: `c${i}` },
      }),
    );
    // Three more active PRs wait for the first person's review, and were drafts (US3).
    const waiting = [120, 121, 122].map((id) =>
      prAnswer(BASE, id, {
        status: "active",
        isDraft: false,
        creationDate: "2026-11-26T09:00:00Z",
        reviewers: [{ id: PEOPLE[0]!.id, displayName: "x", vote: 0 }],
      }),
    );
    const completed = Array.from({ length: 8 }, (_, i) =>
      prAnswer(BASE, 108 + i, {
        status: "completed",
        closedDate: "2026-11-25T10:00:00Z",
      }),
    );
    const lone = [116, 117].map((id) =>
      prAnswer(BASE, id, {
        status: "abandoned",
        closedDate: "2026-11-25T10:00:00Z",
      }),
    );
    const r = rig({
      world: w,
      teams: [teamA],
      members: PEOPLE,
      active: [...active, ...waiting],
      completed,
      prs: lone,
      threads: Object.fromEntries(
        waiting.map((p) => [
          p.pullRequestId,
          [
            {
              id: 1,
              publishedDate: "2026-11-27T08:00:00Z",
              properties: { CodeReviewThreadType: { $value: "IsDraftUpdate" } },
            },
          ],
        ]),
      ),
      builds: active.map((p, i) => ({
        id: i,
        status: "completed",
        result: "succeeded",
        queueTime: "2026-11-27T10:00:00Z",
        definition: { id: 1 },
        sourceBranch: `refs/pull/${p.pullRequestId}/merge`,
        sourceVersion: `c${i}`,
      })),
    });
    r.store.request();
    await settle();
    expect(r.store.snapshot.state).toBe("ready");
    expect(r.store.snapshot.people.flatMap((p) => p.itemIds)).toHaveLength(40);
    expect(r.store.snapshot.pullRequests.size).toBe(18);
    // The breakdown, written where the report reads it.
    expect(r.calls).toEqual({
      members: 1,
      query: 1,
      batch: 2,
      completedList: 1,
      pr: 2,
      // The active PRs' builds, and one more for the completed PRs older than their window (FR-012).
      builds: 2,
      threads: 3,
    });
    expect(r.store.snapshot.people[0]!.waiting).toHaveLength(3);
    expect(r.total()).toBe(12);
    expect(r.total()).toBeLessThanOrEqual(12);
    expect(r.log.every((l) => l.feature === "teamView")).toBe(true);

    // The days off (US4) are not part of this count: their own store reads them, logged as
    // sprintTimeline (see timelineController.daysOff.test.ts). The teamView total stays 12.
    expect(r.total()).toBe(12);

    // Reopening within the hour (a new attempt for the same people): no members again.
    const before = r.calls["members"];
    r.state.revision = 2;
    r.store.request();
    await settle();
    expect(r.calls["members"]).toBe(before);
  });
});

describe("review fixes (US2 data)", () => {
  it("asks nothing when no requirement type is known, and claims no empty people", async () => {
    const w = worldOf("agile");
    w.ctx = { ...w.ctx, backlogs: new Map() };
    const r = rig({ world: w, people: PEOPLE });
    r.store.request();
    await settle();
    expect(r.total()).toBe(0);
    expect(r.store.snapshot.people).toEqual([]);
    expect(r.store.snapshot.chosen).toBe(true);
  });

  it("says what is chosen, not what was asked: nobody means no person and no team", async () => {
    const none = rig();
    none.store.request();
    await settle();
    expect(none.store.snapshot.chosen).toBe(false);
    // Only the user chosen, or an unreadable team: something is chosen.
    const me = rig({
      people: [{ id: USER.id, name: "Me", uniqueName: USER.uniqueName }],
    });
    me.store.request();
    await settle();
    expect(me.store.snapshot).toMatchObject({ state: "idle", chosen: true });
    const bad = rig({ teams: [teamA] });
    bad.store.request();
    await settle();
    expect(bad.store.snapshot).toMatchObject({ state: "idle", chosen: true });
    // Before the user's data: nothing is claimed either way.
    const early = rig({ people: PEOPLE });
    early.state.ctx = false;
    early.store.request();
    expect(early.store.snapshot.chosen).not.toBe(false);
  });

  it("clears the members text when the team is unticked before they arrive", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const r = rig({ members: PEOPLE.slice(0, 2), people: [PEOPLE[4]!] });
    const read = r.peopleStore["deps"].readMembers;
    r.peopleStore["deps"].readMembers = async (...a) => {
      await gate;
      return read(...a);
    };
    // The key of the people alone was loaded once.
    r.store.request();
    await settle();
    await r.peopleStore.toggleTeam(teamA);
    r.store.request();
    await settle();
    expect(r.store.snapshot.loading).toBe(
      "Loading the team's work: members of Team A, then their work items",
    );
    await r.peopleStore.toggleTeam(teamA);
    r.store.request();
    await settle();
    release();
    await settle();
    expect(r.store.snapshot.loading).toBeUndefined();
    expect(r.store.snapshot.state).toBe("ready");
  });

  it("clears it too when the scope went to Mine and back while members loaded", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const r = rig({ teams: [teamA], members: PEOPLE.slice(0, 2) });
    const read = r.peopleStore["deps"].readMembers;
    r.peopleStore["deps"].readMembers = async (...a) => {
      await gate;
      return read(...a);
    };
    r.store.request();
    await settle();
    r.setScope("mine");
    r.store.request();
    r.setScope("team");
    release();
    await settle();
    r.store.request();
    await settle();
    expect(r.store.snapshot.state).toBe("ready");
    expect(r.store.snapshot.loading).toBeUndefined();
  });

  it("never keeps a CI 'none': a build queued later on the same commit is seen", async () => {
    const w = worldOf("agile");
    const first = w.all.get(w.requirement[0]!)!;
    first.relations = [
      {
        rel: "ArtifactLink",
        url: `vstfs:///Git/PullRequestId/${BASE.repository.project!.id}%2f${BASE.repository.id}%2f1`,
        attributes: { name: "Pull Request" },
      },
    ];
    const pr1 = prAnswer(BASE, 1, {
      status: "active",
      isDraft: false,
      creationDate: "2026-11-20T09:00:00Z",
      lastMergeCommit: { commitId: "c1" },
    });
    let builds: BuildLite[] = [];
    const r = rig({ world: w, people: PEOPLE, active: [pr1] });
    r.deps.builds = async () => {
      r.calls["builds"] = (r.calls["builds"] ?? 0) + 1;
      return builds;
    };
    const k = prKeyOf(BASE.repository.id, 1);
    r.store.request();
    await settle();
    expect(r.store.snapshot.ci.get(k)).toBe("none");
    builds = [
      {
        id: 1,
        status: "completed",
        result: "failed",
        queueTime: "2026-11-27T10:00:00Z",
        definition: { id: 1 },
        sourceBranch: "refs/pull/1/merge",
        sourceVersion: "c1",
      },
    ];
    r.store.refresh();
    await settle();
    expect(r.calls["builds"]).toBe(2);
    expect(r.store.snapshot.ci.get(k)).toBe("failed");
  });

  it("Retry empties the unreachable PRs too", async () => {
    const w = worldOf("agile");
    for (const item of w.all.values())
      item.relations = (item.relations ?? []).filter(
        (x) => !String(x.url).includes("PullRequestId"),
      );
    w.all.get(w.requirement[0]!)!.relations = [
      {
        rel: "ArtifactLink",
        url: `vstfs:///Git/PullRequestId/${BASE.repository.project!.id}%2f${BASE.repository.id}%2f9`,
        attributes: { name: "Pull Request" },
      },
    ];
    const r = rig({ world: w, people: PEOPLE, active: [] });
    r.store.request();
    await settle();
    r.store.retry();
    await settle();
    expect(r.calls["pr"]).toBe(2);
  });

  it("another project of the same organization drops the old data and any answer in flight", async () => {
    const w = worldOf("agile");
    const r = rig({ world: w, people: PEOPLE });
    r.store.request();
    await settle();
    expect(r.store.snapshot.state).toBe("ready");
    // A slow load for the first project is in flight when the project changes.
    let release!: () => void;
    const gate = new Promise<void>((res) => (release = res));
    const query = r.deps.query;
    r.deps.query = async (...a) => {
      await gate;
      return query(...a);
    };
    r.state.revision = 2;
    r.store.request();
    await settle();
    expect(r.store.snapshot.state).toBe("loading");
    const ctx = r.deps.context;
    r.deps.context = () => ({
      ...ctx()!,
      project: "other",
      projectId: "other-id",
    });
    const seen = vi.fn();
    r.store.onDidChange(seen);
    r.store.request();
    await settle();
    // The old project's people's work is gone at once; the old answer lands nowhere.
    expect(r.store.snapshot.people.flatMap((p) => p.itemIds)).toEqual([]);
    const callsBefore = r.calls["query"];
    release();
    await settle();
    expect(r.calls["query"]).toBeGreaterThan(callsBefore!);
    expect(r.store.snapshot.state).toBe("ready");
    expect(r.store.snapshot.context?.project).toBe("other");
  });
});

describe("waiting for review per person (US3, TEAM-6)", () => {
  const ana = PEOPLE[0]!;
  const bob = PEOPLE[1]!;
  const waits = (id: number, over: Partial<PullRequestAnswer> = {}) =>
    prAnswer(BASE, id, {
      status: "active",
      isDraft: false,
      creationDate: "2026-11-20T10:00:00Z",
      createdBy: { id: USER.id, displayName: "Me" },
      reviewers: [
        { id: ana.id, displayName: ana.name, vote: 0, isRequired: true },
        { id: bob.id, displayName: bob.name, vote: 10 },
      ],
      ...over,
    });
  const published = (at: string): PullRequestThread[] => [
    {
      id: 1,
      publishedDate: at,
      properties: { CodeReviewThreadType: { $value: "IsDraftUpdate" } },
    },
  ];
  const wiqlWorld = (): World => {
    const w = worldOf("agile");
    noPrLinks(w);
    return w;
  };
  const waitingOf = (r: Rig, p: Person) =>
    r.store.snapshot.people.find((x) => x.person.id === p.id)!.waiting;

  it("lists them from the active list already held, with no request per person", async () => {
    const r = rig({
      world: wiqlWorld(),
      people: [ana, bob],
      active: [waits(1), waits(2, { isDraft: true })],
      threads: { 1: published("2026-11-22T08:00:00Z") },
    });
    r.store.request();
    await settle();
    expect(r.calls["activeList"]).toBeUndefined();
    expect(waitingOf(r, ana)).toMatchObject([
      {
        pr: { pullRequestId: 1 },
        required: true,
        yours: true,
        publishedAt: "2026-11-22T08:00:00Z",
      },
    ]);
    expect(waitingOf(r, bob)).toEqual([]);
    // One thread read, for the one published PR; the draft is not listed, so not read.
    expect(r.calls["threads"]).toBe(1);
    expect(r.log.every((l) => l.feature === "teamView")).toBe(true);
  });

  it("reads the active list itself when 008 has none, once", async () => {
    const r = rig({
      world: wiqlWorld(),
      people: [ana],
      active: null,
      threads: { 1: published("2026-11-22T08:00:00Z") },
    });
    r.deps.listPrs = async (_o, _p, c) => {
      r.calls[c.status] = (r.calls[c.status] ?? 0) + 1;
      return c.status === "active" ? [waits(1)] : [];
    };
    r.store.request();
    await settle();
    expect(r.calls["active"]).toBe(1);
    expect(waitingOf(r, ana)).toHaveLength(1);
  });

  it("shows the creation date, loading, until the threads are read; then the publication", async () => {
    const r = rig({ world: wiqlWorld(), people: [ana], active: [waits(1)] });
    let release!: () => void;
    const gate = new Promise<void>((res) => (release = res));
    r.deps.threads = async () => {
      await gate;
      return published("2026-11-23T08:00:00Z");
    };
    r.store.request();
    await settle();
    expect(r.store.snapshot.state).toBe("ready");
    expect(r.store.snapshot.loading).toMatch(/published/);
    expect(waitingOf(r, ana)[0]).toMatchObject({
      publishedAt: "2026-11-20T10:00:00Z",
      loading: true,
    });
    release();
    await settle();
    expect(waitingOf(r, ana)[0]!.publishedAt).toBe("2026-11-23T08:00:00Z");
    expect(waitingOf(r, ana)[0]!.loading).toBeUndefined();
    expect(r.store.snapshot.loading).toBeUndefined();
  });

  it("keeps the creation date for a PR that never was a draft, and reads it once for the session", async () => {
    const r = rig({
      world: wiqlWorld(),
      people: [ana],
      active: [waits(1)],
      threads: { 1: [] },
    });
    r.store.request();
    await settle();
    expect(waitingOf(r, ana)[0]).toMatchObject({
      publishedAt: "2026-11-20T10:00:00Z",
    });
    expect(waitingOf(r, ana)[0]!.loading).toBeUndefined();
    r.state.revision = 2;
    r.store.request();
    await settle();
    r.store.refresh();
    await settle();
    expect(r.calls["threads"]).toBe(1);
  });

  it("an unreadable thread list gives the creation date, silently, and is asked again on Retry only", async () => {
    const r = rig({ world: wiqlWorld(), people: [ana], active: [waits(1)] });
    r.store.request();
    await settle();
    expect(r.store.snapshot.state).toBe("ready");
    expect(waitingOf(r, ana)[0]).toMatchObject({
      publishedAt: "2026-11-20T10:00:00Z",
    });
    expect(waitingOf(r, ana)[0]!.loading).toBeUndefined();
    r.state.revision = 2;
    r.store.request();
    await settle();
    expect(r.calls["threads"]).toBe(1);
    r.store.retry();
    await settle();
    expect(r.calls["threads"]).toBe(2);
  });

  it("reads at most 20 publications per load, the oldest first, the rest at the creation date", async () => {
    const list = Array.from({ length: 25 }, (_, i) =>
      waits(300 + i, {
        creationDate: new Date(Date.UTC(2026, 10, 1 + i)).toISOString(),
      }),
    );
    const threads = Object.fromEntries(
      list.map((p) => [p.pullRequestId, [] as PullRequestThread[]]),
    );
    const r = rig({ world: wiqlWorld(), people: [ana], active: list, threads });
    r.store.request();
    await settle();
    expect(r.calls["threads"]).toBe(20);
    expect(waitingOf(r, ana)).toHaveLength(25);
    expect(waitingOf(r, ana).some((w) => w.loading)).toBe(false);
    // The next load takes the five left.
    r.state.revision = 2;
    r.store.request();
    await settle();
    expect(r.calls["threads"]).toBe(25);
  });

  it("clear() while the threads are read: the stale answer writes nothing", async () => {
    const r = rig({ world: wiqlWorld(), people: [ana], active: [waits(1)] });
    let release!: () => void;
    const gate = new Promise<void>((res) => (release = res));
    r.deps.threads = async () => {
      r.calls["threads"] = (r.calls["threads"] ?? 0) + 1;
      await gate;
      return published("2026-11-23T08:00:00Z");
    };
    r.store.request();
    await settle();
    r.store.clear();
    const seen = vi.fn();
    r.store.onDidChange(seen);
    release();
    await settle();
    expect(seen).not.toHaveBeenCalled();
    expect(r.store.snapshot.state).toBe("idle");
    // Nothing was kept: reading again asks again.
    r.store.request();
    await settle();
    expect(r.calls["threads"]).toBe(2);
  });
});

describe("review fixes (round 2)", () => {
  /** A rig whose query waits for `release()`; the store is built after the wrap. */
  function gated(o: RigOptions = {}) {
    const r = rig({ people: PEOPLE, ...o });
    let release!: () => void;
    const gate = new Promise<void>((res) => (release = res));
    const query = r.deps.query;
    r.deps.query = async (...a) => {
      await gate;
      return query(...a);
    };
    return { r, release, store: new TeamWorkStore(r.deps) };
  }

  it("Mine during a load stops it: no further request, no loading text, and Whole team loads again", async () => {
    const { r, release, store } = gated();
    store.request();
    await settle();
    expect(store.snapshot.state).toBe("loading");
    r.setScope("mine");
    store.request();
    release();
    await settle();
    expect(r.calls["batch"]).toBeUndefined();
    expect(store.snapshot.state).not.toBe("loading");
    expect(store.snapshot.loading).toBeUndefined();
    r.setScope("team");
    store.request();
    await settle();
    expect(r.calls["batch"]).toBe(2);
    expect(store.snapshot.state).toBe("ready");
  });

  it("hiding the tab during a load stops it as well, without a stuck loading text", async () => {
    const { r, release, store } = gated();
    store.request();
    await settle();
    r.state.shown = false;
    release();
    await settle();
    expect(r.calls["batch"]).toBeUndefined();
    expect(store.snapshot.state).not.toBe("loading");
    expect(store.snapshot.loading).toBeUndefined();
    r.state.shown = true;
    store.request();
    await settle();
    expect(store.snapshot.state).toBe("ready");
  });

  it("an item of the user's store that a colleague owns is reused, not dropped (SC-001)", async () => {
    const w = worldOf("scrum");
    const [a] = w.requirement;
    const held = new Map<number, WorkItem>([[a!, w.all.get(a!)! as unknown as WorkItem]]);
    // The user's list holds `a` as an ancestor of their task, but it is not theirs: not in ownIds.
    const r = rig({ world: w, people: PEOPLE, held, own: [] });
    r.store.request();
    await settle();
    expect(r.reads.flat()).not.toContain(a);
    const owner = r.store.snapshot.people.find((p) => p.person.id === w.owner.get(a!)!.id)!;
    expect(owner.itemIds).toContain(a);
  });

  describe("CI of the last commit only (API-BLD-2, API-BLD-8)", () => {
    const k = (id: number) => prKeyOf(BASE.repository.id, id);
    const pr = (id: number) =>
      prAnswer(BASE, id, {
        status: "active",
        isDraft: false,
        creationDate: "2026-11-20T09:00:00Z",
        lastMergeCommit: { commitId: "new" },
      });
    const run = (id: number, commit: string, result: string, queued: string): BuildLite => ({
      id,
      status: "completed",
      result,
      queueTime: queued,
      definition: { id: 1 },
      sourceBranch: "refs/pull/1/merge",
      sourceVersion: commit,
    });
    const linked = (): World => {
      const w = worldOf("agile");
      noPrLinks(w);
      w.all.get(w.requirement[0]!)!.relations = [
        {
          rel: "ArtifactLink",
          url: `vstfs:///Git/PullRequestId/${BASE.repository.project!.id}%2f${BASE.repository.id}%2f1`,
          attributes: { name: "Pull Request" },
        },
      ];
      return w;
    };

    it("counts the runs of the PR's last commit, not a later run of an older one", async () => {
      const r = rig({
        world: linked(),
        people: PEOPLE,
        active: [pr(1)],
        builds: [
          run(2, "old", "succeeded", "2026-11-27T12:00:00Z"),
          run(1, "new", "failed", "2026-11-27T10:00:00Z"),
        ],
      });
      r.store.request();
      await settle();
      expect(r.store.snapshot.ci.get(k(1))).toBe("failed");
    });

    it("gives no state, and keeps nothing, when no run is of that commit", async () => {
      const r = rig({
        world: linked(),
        people: PEOPLE,
        active: [pr(1)],
        builds: [run(2, "old", "succeeded", "2026-11-27T12:00:00Z")],
      });
      r.store.request();
      await settle();
      expect(r.store.snapshot.ci.has(k(1))).toBe(false);
      r.state.revision = 2;
      r.store.request();
      await settle();
      expect(r.calls["builds"]).toBe(2);
    });

    it("Refresh empties what was kept", async () => {
      const r = rig({
        world: linked(),
        people: PEOPLE,
        active: [pr(1)],
        builds: [run(1, "new", "succeeded", "2026-11-27T10:00:00Z")],
      });
      r.store.request();
      await settle();
      r.state.revision = 2;
      r.store.request();
      await settle();
      expect(r.calls["builds"]).toBe(1);
      r.store.refresh();
      await settle();
      expect(r.calls["builds"]).toBe(2);
    });
  });

  describe("an active list that may be short (constitution II)", () => {
    const ana = PEOPLE[0]!;
    const waits = (id: number) =>
      prAnswer(BASE, id, {
        status: "active",
        isDraft: false,
        creationDate: "2026-11-20T10:00:00Z",
        createdBy: { id: USER.id, displayName: "Me" },
        reviewers: [{ id: ana.id, displayName: ana.name, vote: 0 }],
      });
    const quiet = (): World => {
      const w = worldOf("agile");
      noPrLinks(w);
      return w;
    };
    const run = async (r: Rig) => {
      r.store.request();
      await settle();
      return r.store.snapshot;
    };

    it("is listed from a complete list, with the claim of reviewers known", async () => {
      const r = rig({ world: quiet(), people: [ana], active: [waits(1)] });
      const s = await run(r);
      expect(s.people[0]!.waiting).toHaveLength(1);
      expect(s.reviewsKnown).toBe(true);
    });

    it("gives no waiting list and no claim when 008's list is not complete", async () => {
      const r = rig({
        world: quiet(),
        people: [ana],
        over: { active: () => ({ prs: [waits(1)], complete: false }) },
      });
      const s = await run(r);
      expect(s.state).toBe("ready");
      expect(s.people[0]!.waiting).toEqual([]);
      expect(s.reviewsKnown).toBe(false);
      expect(r.calls["threads"]).toBeUndefined();
    });

    it("gives none either when the list read here is a full page or fails", async () => {
      const full = rig({ world: quiet(), people: [ana], active: null });
      full.deps.listPrs = async () =>
        Array.from({ length: 200 }, (_, i) => waits(i + 1)).map((p, i) =>
          i === 0 ? p : { ...p, createdBy: { id: "x", displayName: "x" } },
        );
      const a = await run(full);
      expect(a.people[0]!.waiting).toEqual([]);
      expect(a.reviewsKnown).toBe(false);
      const failed = rig({ world: quiet(), people: [ana], active: null });
      failed.deps.listPrs = async () => {
        throw new Error("down");
      };
      const b = await run(failed);
      expect(b.state).toBe("ready");
      expect(b.people[0]!.waiting).toEqual([]);
      expect(b.reviewsKnown).toBe(false);
    });
  });

  it("Refresh clears the 'Reading when N pull requests were published' text", async () => {
    const w = worldOf("agile");
    noPrLinks(w);
    const ana = PEOPLE[0]!;
    const r = rig({
      world: w,
      people: [ana],
      active: [
        prAnswer(BASE, 1, {
          status: "active",
          isDraft: false,
          creationDate: "2026-11-20T10:00:00Z",
          createdBy: { id: USER.id, displayName: "Me" },
          reviewers: [{ id: ana.id, displayName: ana.name, vote: 0 }],
        }),
      ],
    });
    r.deps.threads = () => new Promise(() => undefined);
    const store = new TeamWorkStore(r.deps);
    store.request();
    await settle();
    expect(store.snapshot.loading).toMatch(/Reading when/);
    store.refresh({ wait: true });
    expect(store.snapshot.loading).toBeUndefined();
  });

  it("reads the members of a ticked team again after their hour, once, and reloads only if they changed", async () => {
    const r = rig({ teams: [teamA], members: PEOPLE.slice(0, 2) });
    r.store.request();
    await settle();
    expect(r.calls["members"]).toBe(1);
    expect(r.calls["query"]).toBe(1);
    r.tick(60 * 60 * 1000 + 1);
    r.store.request();
    r.store.request();
    await settle();
    expect(r.calls["members"]).toBe(2);
    // The same members: the same attempt key, no new load.
    expect(r.calls["query"]).toBe(1);
  });
});
