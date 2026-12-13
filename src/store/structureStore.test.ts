import { describe, expect, it, vi } from "vitest";
import { StructureStore, type StructureDeps } from "./structureStore";
import type { Connection } from "./connectionStore";
import { structureFixture } from "../core/structure/structureFixture";

const conn: Connection = {
  org: "o",
  project: "P",
  projectId: "id",
  templateTypeId: "t",
  source: "settings",
  auth: "pat",
};

const fx = structureFixture("agile");
const byId = (id: string) => {
  const t = fx.teams.find((x) => x.id === id);
  if (!t || !t.reads.ok) throw new Error("no team");
  return t.reads;
};

function setup(failTeam?: string) {
  const calls = { tree: 0, area: 0, settings: 0, fields: 0, iterations: 0 };
  let c: Connection | undefined = conn;
  let time = Date.UTC(2026, 5, 1, 12);
  const deps: StructureDeps = {
    connection: () => c,
    projectTeams: async () => fx.teams.map((t) => ({ id: t.id, name: t.name })),
    myTeamIds: async () => [fx.teams[0]!.id],
    iterationTree: async () => (calls.tree++, fx.tree),
    areaTree: async () => (calls.area++, fx.areaTree),
    teamSettings: async (_o, _p, id) => {
      calls.settings++;
      if (id === failTeam) throw new Error("403");
      return byId(id).settings;
    },
    teamFieldValues: async (_o, _p, id) => (calls.fields++, byId(id).fieldValues),
    teamIterations: async (_o, _p, id) => (calls.iterations++, [...byId(id).iterations]),
    now: () => time,
  };
  const store = new StructureStore(deps);
  const ready = () =>
    new Promise<void>((resolve) => {
      const check = () => store.model()?.iterations.state !== "loading" && resolve();
      store.onDidChange(check);
      check();
    });
  const total = () => Object.values(calls).reduce((a, b) => a + b, 0);
  return {
    store,
    calls,
    total,
    ready,
    set: (x: Connection | undefined) => (c = x),
    tick: (ms: number) => (time += ms),
  };
}

describe("StructureStore", () => {
  it("starts loading and has no model when signed out", () => {
    const { store, set } = setup();
    expect(store.model()?.iterations.state).toBe("loading");
    set(undefined);
    expect(store.model()).toBeUndefined();
  });

  it("first load is 2 + 3 x teams requests", async () => {
    const { store, total, ready } = setup();
    store.model();
    await ready();
    expect(total()).toBe(2 + 3 * fx.teams.length);
    const m = store.model()!;
    expect(m.teams).toHaveLength(fx.teams.length);
    expect(m.teams[0]!.yours).toBe(true);
    expect(m.iterations.rows.length).toBeGreaterThan(0);
    expect(m.areas.state).toBe("ready");
    expect(m.areas.rows.length).toBeGreaterThan(0);
    expect(m.areas.teamFieldIsArea).toBe(true);
  });

  it("reads nothing more after the project changed, within the cache time", async () => {
    const { store, total, ready, tick } = setup();
    store.model();
    await ready();
    const n = total();
    tick(60_000);
    store.projectChanged();
    store.model();
    await ready();
    expect(total()).toBe(n);
  });

  it("refresh reads everything again", async () => {
    const { store, total, ready } = setup();
    store.model();
    await ready();
    const n = total();
    store.refresh();
    store.model();
    await ready();
    expect(total()).toBe(2 * n);
  });

  it("a failing team is unreadable and the rest load", async () => {
    const { store, ready } = setup(fx.teams[1]!.id);
    store.model();
    await ready();
    const m = store.model()!;
    const bad = m.teams.find((t) => t.id === fx.teams[1]!.id)!;
    expect(bad.status).toBe("unreadable");
    expect(m.teams.filter((t) => t.status !== "unreadable")).toHaveLength(fx.teams.length - 1);
    expect(m.iterations.state).toBe("ready");
  });

  it("reads at most 4 teams at a time", async () => {
    let running = 0;
    let max = 0;
    const s = new StructureStore({
      connection: () => conn,
      projectTeams: async () =>
        Array.from({ length: 9 }, (_, i) => ({ id: `t${i}`, name: `T${i}` })),
      myTeamIds: async () => [],
      iterationTree: async () => fx.tree,
      areaTree: async () => ({ name: "P", hasChildren: false }),
      teamSettings: async () => {
        running++;
        max = Math.max(max, running);
        await new Promise((r) => setTimeout(r, 5));
        running--;
        return byId(fx.teams[0]!.id).settings;
      },
      teamFieldValues: async () => byId(fx.teams[0]!.id).fieldValues,
      teamIterations: async () => [],
    });
    const done = vi.fn();
    s.onDidChange(done);
    s.model();
    await vi.waitFor(() => expect(done).toHaveBeenCalled());
    expect(max).toBeLessThanOrEqual(4);
    expect(max).toBeGreaterThan(1);
  });
});
