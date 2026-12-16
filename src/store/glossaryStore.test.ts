import { describe, expect, it, vi } from "vitest";
import { GlossaryStore, type GlossaryDeps } from "./glossaryStore";
import type { Connection } from "./connectionStore";
import { processModelOf, teamBacklogOf } from "../../test/support/processFixtures";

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

  it("reads a type on loadType, once each, with one project-fields read", async () => {
    const { store, calls } = make();
    store.model();
    await tick();
    expect(store.model()?.fields).toEqual({});
    store.loadType("Bug");
    await tick();
    expect(store.model()?.fields["Bug"]?.state).toBe("ready");
    store.loadType("Task");
    await tick();
    store.loadType("Bug");
    await tick();
    expect(store.model()?.fields["Task"]?.state).toBe("ready");
    expect(calls).toEqual({ pf: 1, tf: 2, form: 2 });
  });

  it("fails a section on its own", async () => {
    const { store } = make("Task");
    store.model();
    await tick();
    store.loadType("Task");
    store.loadType("Bug");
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
    expect(read).toEqual([]);
    await store.loadAllTypes();
    expect(peak).toBeLessThanOrEqual(4);
    expect(peak).toBeGreaterThan(1);
    expect([...read].sort()).toEqual(names);
    expect(names.every((n) => store.model()?.fields[n]?.state === "ready")).toBe(true);
    await store.loadAllTypes();
    expect(read).toHaveLength(names.length);
  });
});

describe("GlossaryStore teams", () => {
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const make = (teams: () => Promise<string[]>) =>
    new GlossaryStore({
      connection: () => conn("P"),
      projectFields: async () => [],
      typeForm: async () => undefined,
      typeFields: async () => [],
      teams,
    });

  it("lists every team the reader answers, set up or not (053/FR-007)", async () => {
    const all = ["My Team", "Past Team", "Future Team", "Gap Team"];
    const a = make(async () => all);
    a.model();
    await tick();
    expect(a.model()?.teams).toEqual({ state: "ready", items: all });
  });

  it("lists the teams' names, empty when there are none, error on a failure", async () => {
    const a = make(async () => ["Alpha", "Beta"]);
    a.model();
    await tick();
    expect(a.model()?.teams).toEqual({ state: "ready", items: ["Alpha", "Beta"] });
    const b = make(async () => []);
    b.model();
    await tick();
    expect(b.model()?.teams).toEqual({ state: "ready", items: [] });
    const c = make(async () => {
      throw new Error("500");
    });
    c.model();
    await tick();
    expect(c.model()?.teams).toEqual({ state: "error" });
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

describe("GlossaryStore process header (053/FR-002, FR-010)", () => {
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const named = (
    list: () => Promise<{ typeId: string; name: string; parentProcessTypeId?: string }[]>,
  ) => {
    let reads = 0;
    const store = new GlossaryStore({
      connection: () => ({ ...conn("P"), templateName: "Agile Custom", templateTypeId: "c" }),
      projectFields: async () => [],
      typeForm: async () => undefined,
      typeFields: async () => [],
      processList: async () => {
        reads++;
        return list();
      },
    });
    return { store, reads: () => reads };
  };

  it("names the parent of an inherited process, one read of the list", async () => {
    const { store, reads } = named(async () => [
      { typeId: "a", name: "Agile", parentProcessTypeId: "0" },
      { typeId: "c", name: "Agile Custom", parentProcessTypeId: "a" },
    ]);
    store.model();
    await tick();
    expect(store.model()?.process).toEqual({ name: "Agile Custom", parent: "Agile" });
    expect(reads()).toBe(1);
  });

  it("keeps the name alone when the list fails", async () => {
    const { store } = named(async () => {
      throw new Error("500");
    });
    store.model();
    await tick();
    expect(store.model()?.process).toEqual({ name: "Agile Custom" });
  });

  it("has no process without a name", async () => {
    const { store } = setup();
    store.model();
    await tick();
    expect(store.model()?.process).toBeUndefined();
  });
});

describe("GlossaryStore backlog levels (053/FR-003)", () => {
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const process = processModelOf("agile-custom");
  const mk = (backlog: GlossaryDeps["backlog"]) =>
    new GlossaryStore({
      connection: () => conn("P"),
      projectFields: async () => [],
      typeForm: async () => undefined,
      typeFields: async () => [],
      processModel: async () => process,
      backlog,
    });

  it("groups the types by the default team's levels", async () => {
    const store = mk(async () => teamBacklogOf("agile-custom"));
    store.model();
    await tick();
    expect(store.model()?.groups?.map((g) => g.name)).toContain("Work items");
  });

  it("a backlog that cannot be read leaves one group without headings", async () => {
    const store = mk(async () => {
      throw new Error("x");
    });
    store.model();
    await tick();
    const groups = store.model()?.groups;
    expect(groups).toHaveLength(1);
    expect(groups?.[0]?.name).toBeUndefined();
  });
});
