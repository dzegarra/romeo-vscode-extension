import { describe, expect, it, vi } from "vitest";
import { FILTER_FIELDS_KEY, FilterFieldsStore } from "./filterFieldsStore";

// The added fields in the global state (062/FR-021).

function setup(initial?: unknown) {
  const data = new Map<string, unknown>();
  if (initial !== undefined) data.set(FILTER_FIELDS_KEY, initial);
  const storage = {
    get: <T>(k: string) => data.get(k) as T | undefined,
    update: vi.fn(async (k: string, v: unknown) => {
      data.set(k, v);
    }),
  };
  const store = new FilterFieldsStore(storage);
  const changes = vi.fn();
  store.onDidChange(changes);
  return { store, data, storage, changes };
}

describe("FilterFieldsStore", () => {
  it.each(["basic", "agile", "scrum", "cmmi"])("%s: keeps its own fields", (project) => {
    const { store, data } = setup();
    store.add("Org", [project], "Custom.Size");
    expect(data.get(FILTER_FIELDS_KEY)).toEqual({ [`org/${project}`]: ["Custom.Size"] });
    expect(store.list("org", [project.toUpperCase()])).toEqual(["Custom.Size"]);
    expect(store.list("other", [project])).toEqual([]);
  });

  it("lists several projects together, and adds to and removes from each given", () => {
    const { store, changes } = setup();
    store.add("o", ["a"], "Custom.A");
    store.add("o", ["a", "b"], "Custom.Both");
    expect(store.list("o", ["a", "b", "c"])).toEqual(["Custom.A", "Custom.Both"]);
    expect(store.list("o", ["b"])).toEqual(["Custom.Both"]);
    expect(changes).toHaveBeenCalledTimes(2);
    store.remove("o", ["a", "b"], "custom.both");
    expect(store.list("o", ["a", "b"])).toEqual(["Custom.A"]);
    expect(changes).toHaveBeenCalledTimes(3);
  });

  it("writes and fires only on a change", () => {
    const { store, storage, changes } = setup();
    store.add("o", ["a"], "Custom.A");
    store.add("o", ["a"], "custom.a");
    store.remove("o", ["a"], "Custom.B");
    expect(storage.update).toHaveBeenCalledTimes(1);
    expect(changes).toHaveBeenCalledTimes(1);
  });

  it("ignores damaged stored data", () => {
    expect(setup("nope").store.list("o", ["a"])).toEqual([]);
    expect(setup({ "o/a": 3, "o/b": [1, "Custom.B"] }).store.list("o", ["a", "b"])).toEqual([
      "Custom.B",
    ]);
  });
});
