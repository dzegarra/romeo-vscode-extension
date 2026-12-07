import { describe, expect, it, vi } from "vitest";
import { GlossaryStore, type GlossaryDeps } from "./glossaryStore";
import type { Connection } from "./connectionStore";

const conn = (project: string): Connection => ({
  org: "o",
  project,
  projectId: "id",
  templateTypeId: "t",
  source: "settings",
  auth: "pat",
});

function setup() {
  let c: Connection | undefined = conn("P");
  const deps: GlossaryDeps = {
    connection: () => c,
    projectFields: async () => [],
    typeForm: async () => undefined,
    typeFields: async () => [],
  };
  return { store: new GlossaryStore(deps), set: (x: Connection | undefined) => (c = x) };
}

describe("GlossaryStore skeleton", () => {
  it("starts every section loading", () => {
    const { store } = setup();
    expect(store.model()).toEqual({
      project: "P",
      types: { state: "loading" },
      fields: {},
      boards: { state: "loading" },
      tags: { state: "loading" },
      teams: { state: "loading" },
    });
  });

  it("has no model when signed out", () => {
    const { store, set } = setup();
    set(undefined);
    expect(store.model()).toBeUndefined();
  });

  it("starts over on Refresh and on a project change, and says so", () => {
    const { store, set } = setup();
    const first = store.model();
    const seen = vi.fn();
    store.onDidChange(seen);
    store.refresh();
    expect(store.model()).not.toBe(first);
    set(conn("Q"));
    store.projectChanged();
    expect(store.model()?.project).toBe("Q");
    expect(seen).toHaveBeenCalledTimes(2);
  });

  it("keeps cache entries for the process-metadata time, and Refresh forgets them", async () => {
    let t = 0;
    const store = new GlossaryStore({
      connection: () => conn("P"),
      projectFields: async () => [],
      typeForm: async () => undefined,
      typeFields: async () => [],
      now: () => t,
    });
    const load = vi.fn(async () => 1);
    await store.cache.get("o", "k", load);
    t = 23 * 3600_000;
    await store.cache.get("o", "k", load);
    expect(load).toHaveBeenCalledTimes(1);
    store.refresh();
    await store.cache.get("o", "k", load);
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("GlossaryStore fields (030 T006)", () => {
  const process = {
    types: [
      { name: "Bug", states: [], disabled: false },
      { name: "Task", states: [], disabled: false },
    ],
    bugTypes: [],
    hiddenTypes: [],
  } as never;
  const tick = () => new Promise((r) => setTimeout(r, 0));

  function make(fail?: string) {
    const calls = { pf: 0, tf: 0, form: 0 };
    const store = new GlossaryStore({
      connection: () => conn("P"),
      projectFields: async () => {
        calls.pf++;
        return [{ referenceName: "System.Title", name: "Title", type: "string" }];
      },
      typeForm: async () => {
        calls.form++;
        return undefined;
      },
      typeFields: async (_o, _p, t) => {
        calls.tf++;
        if (t === fail) throw new Error("x");
        return [{ referenceName: "System.Title", alwaysRequired: true }];
      },
      processModel: async () => process,
    });
    return { store, calls };
  }

  it("reads the first type once, then another on pick, with one project-fields read", async () => {
    const { store, calls } = make();
    store.model();
    await tick();
    expect(store.model()?.chosen).toBe("Bug");
    expect(store.model()?.fields["Bug"]?.state).toBe("ready");
    store.pickType("Task");
    await tick();
    store.pickType("Bug");
    await tick();
    expect(store.model()?.chosen).toBe("Bug");
    expect(store.model()?.fields["Task"]?.state).toBe("ready");
    expect(calls).toEqual({ pf: 1, tf: 2, form: 2 });
  });

  it("fails a section on its own", async () => {
    const { store } = make("Task");
    store.model();
    await tick();
    store.pickType("Task");
    await tick();
    expect(store.model()?.fields["Task"]).toEqual({ state: "error" });
    expect(store.model()?.fields["Bug"]?.state).toBe("ready");
  });
});

describe("GlossaryStore loadAllTypes (030 T011)", () => {
  const names = ["A", "B", "C", "D", "E", "F", "G"];
  const process = {
    types: names.map((name) => ({ name, states: [], disabled: false })),
    bugTypes: [],
    hiddenTypes: [],
  } as never;
  const tick = () => new Promise((r) => setTimeout(r, 0));

  it("reads the missing types at most 4 at a time, and none twice", async () => {
    let running = 0;
    let peak = 0;
    const read: string[] = [];
    const store = new GlossaryStore({
      connection: () => conn("P"),
      projectFields: async () => [],
      typeForm: async () => undefined,
      typeFields: async (_o, _p, t) => {
        read.push(t);
        running++;
        peak = Math.max(peak, running);
        await tick();
        running--;
        return [];
      },
      processModel: async () => process,
    });
    store.model();
    await tick();
    await tick();
    expect(read).toEqual(["A"]);
    await store.loadAllTypes();
    expect(peak).toBeLessThanOrEqual(4);
    expect(peak).toBeGreaterThan(1);
    expect([...read].sort()).toEqual(names);
    expect(names.every((n) => store.model()?.fields[n]?.state === "ready")).toBe(true);
    await store.loadAllTypes();
    expect(read).toHaveLength(names.length);
  });
});

describe("GlossaryStore boards (030 T009)", () => {
  const level = (name: string, hidden = false) => ({
    id: name,
    name,
    rank: 0,
    kind: "requirement",
    types: [],
    hidden,
  });
  const backlog = {
    levels: [level("Stories"), level("Epics", true)],
    bugTypes: [],
    otherTypes: [],
  } as never;
  const process = {
    types: [{ name: "Bug", states: [], disabled: false }],
    bugTypes: [],
    hiddenTypes: [],
  } as never;
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const cols = [
    { name: "New", columnType: "incoming", isSplit: false, stateMappings: { Bug: "New" } },
  ];

  function make(teams: { id: string; name: string; backlog?: never }[], failBoard = false) {
    const calls = { boards: 0, board: 0, teams: 0 };
    const store = new GlossaryStore({
      connection: () => conn("P"),
      projectFields: async () => [],
      typeForm: async () => undefined,
      typeFields: async () => [],
      processModel: async () => process,
      teams: async () => {
        calls.teams++;
        return teams;
      },
      boards: async () => {
        calls.boards++;
        return [
          { id: "b1", name: "Stories" },
          { id: "b2", name: "Epics" },
        ];
      },
      board: async () => {
        calls.board++;
        if (failBoard) throw new Error("400");
        return cols;
      },
    });
    return { store, calls };
  }

  it("says noTeams without chosen teams", async () => {
    const { store } = make([]);
    store.model();
    await tick();
    expect(store.model()?.boards).toEqual({ state: "noTeams" });
    expect(store.model()?.teams).toEqual({ state: "noTeams" });
  });

  it("lists the chosen teams' names", async () => {
    const { store } = make([
      { id: "t1", name: "Alpha" },
      { id: "t2", name: "Beta" },
    ]);
    store.model();
    await tick();
    expect(store.model()?.teams).toEqual({ state: "ready", items: ["Alpha", "Beta"] });
  });

  it("reads the visible levels only and builds the blocks", async () => {
    const { store, calls } = make([{ id: "t1", name: "Alpha", backlog }]);
    store.model();
    await tick();
    expect(calls).toMatchObject({ boards: 1, board: 1 });
    expect(store.model()?.boards).toEqual({
      state: "ready",
      items: [
        {
          team: "Alpha",
          board: "Stories",
          columns: [{ name: "New", kind: "incoming", split: false, states: { Bug: "New" } }],
        },
      ],
    });
  });

  it("shows a failed board as an error block, and a team without backlog as failed", async () => {
    const { store } = make(
      [
        { id: "t1", name: "Alpha", backlog },
        { id: "t2", name: "Beta" },
      ],
      true,
    );
    store.model();
    await tick();
    expect(store.model()?.boards).toEqual({
      state: "ready",
      items: [
        { team: "Alpha", board: "Stories", error: true },
        { team: "Beta", board: "", error: true },
      ],
    });
  });

  it("costs no request on a warm second open", async () => {
    const { store, calls } = make([{ id: "t1", name: "Alpha", backlog }]);
    store.model();
    await tick();
    const before = { ...calls };
    store.projectChanged();
    store.model();
    await tick();
    expect(calls.boards).toBe(before.boards);
    expect(calls.board).toBe(before.board);
    expect(store.model()?.boards.state).toBe("ready");
  });
});

describe("GlossaryStore tags (030 T012)", () => {
  const tick = () => new Promise((r) => setTimeout(r, 0));
  function make(read: () => Promise<string[]>) {
    const tags = vi.fn(read);
    const store = new GlossaryStore({
      connection: () => conn("P"),
      projectFields: async () => [],
      typeForm: async () => undefined,
      typeFields: async () => [],
      tags,
    });
    return { store, tags };
  }

  it("is ready with the names, or empty", async () => {
    const a = make(async () => ["repro", "ux"]);
    a.store.model();
    await tick();
    expect(a.store.model()?.tags).toEqual({ state: "ready", items: ["repro", "ux"] });
    const b = make(async () => []);
    b.store.model();
    await tick();
    expect(b.store.model()?.tags).toEqual({ state: "ready", items: [] });
  });

  it("fails on its own, and a read is cached until Refresh", async () => {
    const e = make(async () => {
      throw new Error("500");
    });
    e.store.model();
    await tick();
    expect(e.store.model()?.tags).toEqual({ state: "error" });
    const c = make(async () => ["a"]);
    c.store.model();
    await tick();
    c.store.projectChanged();
    c.store.model();
    await tick();
    expect(c.tags).toHaveBeenCalledTimes(1);
    c.store.refresh();
    c.store.model();
    await tick();
    expect(c.tags).toHaveBeenCalledTimes(2);
  });
});
