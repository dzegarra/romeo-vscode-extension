import { describe, expect, it, vi } from "vitest";
import { Emitter } from "../core/emitter";
import { known } from "../core/sidebar/inputs";
import { branchFacts } from "../core/sidebar/testing/facts";
import { NO_FILTERS, type FilterSet } from "../webview/protocol";
import type { MyWorkState } from "./myWorkStore";
import { filtersKey, SidebarStore, type ProjectRef } from "./sidebarStore";

const AGILE: ProjectRef = { org: "Example-Org", project: "My Agile Project" };

function setup(start: ProjectRef | null = AGILE) {
  const myWork = new Emitter<MyWorkState>();
  let state: MyWorkState = { kind: "loading" };
  const saved = new Map<string, unknown>();
  const storage = {
    get: <T>(k: string) => saved.get(k) as T | undefined,
    update: vi.fn(async (k: string, v: unknown) => {
      if (v === undefined) saved.delete(k);
      else saved.set(k, v);
    }),
  };
  let project: ProjectRef | undefined = start ?? undefined;
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  const store = new SidebarStore({
    myWork: {
      get state() {
        return state;
      },
      onDidChange: myWork.event,
    },
    storage,
    project: () => project,
  });
  const changes: unknown[] = [];
  store.onDidChange((i) => changes.push(i));
  return {
    store,
    saved,
    storage,
    changes,
    fetchSpy,
    setList: (s: MyWorkState) => {
      state = s;
      myWork.fire(s);
    },
    setProject: (p: ProjectRef | undefined) => (project = p),
  };
}

const HIDE_PROPOSED: FilterSet = { ...NO_FILTERS, hiddenStates: ["Proposed"] };

describe("SidebarStore filters from before 019 (FR-003)", () => {
  it("a stored set with missing keys reads as empty there and keeps the rest", () => {
    const { store, saved } = setup();
    saved.set("sidebar.filters:example-org/my agile project", {
      hiddenTypes: ["Thing"],
      hiddenCategories: ["Proposed"],
      hiddenPrStatuses: [],
    });
    // The category group is gone (019 Q2): an old hiddenCategories loads and is dropped.
    expect(store.filters).toEqual({ ...NO_FILTERS, hiddenTypes: ["Thing"] });
    expect(store.filters.hiddenStates).toEqual([]);
  });

  it("an invalid stored set reads as the default", () => {
    const { store, saved } = setup();
    saved.set("sidebar.filters:example-org/my agile project", { hiddenTypes: "x" });
    expect(store.filters).toEqual(NO_FILTERS);
  });
});

describe("SidebarStore (010 T011)", () => {
  it("facts of 007–009 start unknown", () => {
    const { store } = setup();
    const i = store.inputs;
    expect(i.branches.current.status).toBe("unknown");
    expect(i.pullRequests.mine.status).toBe("unknown");
    expect(i.pullRequests.linked.status).toBe("unknown");
    expect(i.reviews.waiting.status).toBe("unknown");
    expect(i.filters).toEqual(NO_FILTERS);
    expect(i.search).toBe("");
  });

  it("keeps filter choices in globalState under sidebar.filters:<org>/<project> (FR-009)", async () => {
    const { store, saved } = setup();
    await store.setFilters(HIDE_PROPOSED);
    expect([...saved.keys()]).toEqual(["sidebar.filters:example-org/my agile project"]);
    expect(store.filters).toEqual(HIDE_PROPOSED);
  });

  it("switching project loads that project's filters", async () => {
    const { store, setProject } = setup();
    await store.setFilters(HIDE_PROPOSED);
    setProject({ org: "example-org", project: "My CMMI project" });
    expect(store.filters).toEqual(NO_FILTERS);
    await store.setFilters({ ...NO_FILTERS, hiddenTypes: ["x"] });
    setProject({ org: "example-org", project: "My Agile Project" });
    expect(store.filters).toEqual(HIDE_PROPOSED);
  });

  it("a stored value that is not a filter set reads as the default", () => {
    const { store, saved } = setup();
    saved.set(filtersKey({ org: "example-org", project: "my agile project" }), { hiddenTypes: 3 });
    expect(store.filters).toEqual(NO_FILTERS);
  });

  it("no project: the default filters, and setFilters stores nothing", async () => {
    const { store, storage } = setup(null);
    await store.setFilters(HIDE_PROPOSED);
    expect(storage.update).not.toHaveBeenCalled();
    expect(store.filters).toEqual(NO_FILTERS);
  });

  it("emits one change per input change", async () => {
    const { store, changes, setList } = setup();
    setList({ kind: "idle" });
    expect(changes).toHaveLength(1);
    await store.setFilters(HIDE_PROPOSED);
    expect(changes).toHaveLength(2);
    store.setSearch("cards");
    store.setSearch(" cards ");
    expect(changes).toHaveLength(3);
    await store.resetFilters(true);
    expect(changes).toHaveLength(4);
    expect(store.inputs.search).toBe("");
    expect(store.filters).toEqual(NO_FILTERS);
    store.setBranchFacts(branchFacts({ current: known(null, "t") }));
    expect(changes).toHaveLength(5);
  });

  it("Reset to default keeps the search; Show all clears it (story 4.6)", async () => {
    const { store } = setup();
    store.setSearch("cards");
    await store.resetFilters(false);
    expect(store.inputs.search).toBe("cards");
  });

  it("makes no request of its own", async () => {
    const { store, fetchSpy, setList } = setup();
    setList({ kind: "idle" });
    await store.setFilters(HIDE_PROPOSED);
    store.setSearch("x");
    await store.resetFilters(true);
    expect(store.inputs).toBeDefined();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});

describe("SidebarStore: reveal (010 T030, Edge Cases)", () => {
  it("keeps the revealed id until the next filter change", async () => {
    const { store } = setup();
    store.reveal(40);
    expect(store.inputs.revealId).toBe(40);
    store.setSearch("x");
    expect(store.inputs.revealId).toBe(40);
    await store.setFilters(HIDE_PROPOSED);
    expect(store.inputs.revealId).toBeUndefined();
    store.reveal(41);
    await store.resetFilters(false);
    expect(store.inputs.revealId).toBeUndefined();
  });
});
