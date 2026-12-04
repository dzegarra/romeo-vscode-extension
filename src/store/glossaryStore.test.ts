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
    await store.cache.get("k", load);
    t = 23 * 3600_000;
    await store.cache.get("k", load);
    expect(load).toHaveBeenCalledTimes(1);
    store.refresh();
    await store.cache.get("k", load);
    expect(load).toHaveBeenCalledTimes(2);
  });
});
