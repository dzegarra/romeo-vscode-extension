import { describe, expect, it, vi } from "vitest";
import { DiskCache, type DiskStore } from "../azdo/diskCache";
import { currentFeature } from "../azdo/feature";
import type { Connection } from "./connectionStore";
import {
  CHOSEN_KEY,
  HISTORIES_IN_FLIGHT,
  TimelineStore,
  type Storage,
  type TimelineDeps,
  type TimelineIteration,
} from "./timelineStore";

const connection: Connection = {
  org: "o",
  project: "P",
  projectId: "pid",
  templateTypeId: "tpl",
  source: "settings",
  auth: "pat",
};

const it1 = (id: string, current: boolean, team = "T"): TimelineIteration => ({
  id,
  name: id,
  team,
  current,
});

function storage(initial?: string[]): Storage & { value?: unknown } {
  const s: Storage & { value?: unknown } = {
    value: initial,
    get: <T>() => s.value as T | undefined,
    update: (_k: string, v: unknown) => {
      s.value = v;
    },
  };
  return s;
}

const flush = () => new Promise((r) => setTimeout(r, 0));

function setup(extra: Partial<TimelineDeps> = {}, initial?: string[]) {
  const store = storage(initial);
  const pending: { id: number; resolve: (v: unknown[]) => void; reject: (e: Error) => void }[] = [];
  const features: string[] = [];
  const updates = vi.fn(
    (_o: string, _p: string, id: number) =>
      new Promise<unknown[]>((resolve, reject) => {
        features.push(currentFeature());
        pending.push({ id, resolve, reject });
      }),
  );
  const t = new TimelineStore({
    connection: () => connection,
    iterations: async () => [it1("a", true), it1("b", false), it1("c", true, "U")],
    storage: store,
    updates,
    ...extra,
  });
  return { t, store, pending, updates, features };
}

describe("chosen iterations (014 T010)", () => {
  it("defaults to the current sprint of each followed team", async () => {
    const { t } = setup();
    expect((await t.choices()).filter((c) => c.chosen).map((c) => c.id)).toEqual(["a", "c"]);
  });

  it("keeps the choice in workspaceState and ignores iterations that no longer exist", async () => {
    const { t, store } = setup({}, ["b", "gone"]);
    expect((await t.choices()).filter((c) => c.chosen).map((c) => c.id)).toEqual(["b"]);
    const seen = vi.fn();
    t.onDidChange(seen);
    await t.chooseIterations(["a", "b"]);
    expect(store.value).toEqual(["a", "b"]);
    expect(seen).toHaveBeenCalledWith({ kind: "iterations" });
    await t.chooseIterations([]);
    expect(store.value).toBeUndefined();
    expect((await t.choices()).filter((c) => c.chosen).map((c) => c.id)).toEqual(["a", "c"]);
    expect(CHOSEN_KEY).toBe("romeo-azdo.timeline.iterations");
  });
});

describe("project change", () => {
  it("reads the iterations again for another project, so its sprints can be chosen", async () => {
    const at = { ...connection };
    const { t } = setup({
      connection: () => at,
      iterations: async () =>
        at.project === "P" ? [it1("a", true)] : [it1("x", true), it1("y", false)],
    });
    expect((await t.choices()).map((c) => c.id)).toEqual(["a"]);
    at.project = "Q";
    await t.chooseIterations(["y"]);
    expect((await t.choices()).filter((c) => c.chosen).map((c) => c.id)).toEqual(["y"]);
  });
});

describe("history reads (014 T010)", () => {
  const item = (id: number, rev = 1) => ({ id, rev, project: "P" });

  it("reads nothing while hidden, then starts when shown", async () => {
    const { t, updates } = setup();
    t.request([item(1), item(2)]);
    await flush();
    expect(updates).not.toHaveBeenCalled();
    expect(t.loading).toBe(2);
    t.setVisible(true);
    expect(updates).toHaveBeenCalledTimes(2);
  });

  it("runs at most 6 at once, logs under sprintTimeline, and tells when each arrives", async () => {
    const { t, pending, updates, features } = setup();
    t.setVisible(true);
    const seen = vi.fn();
    t.onDidChange(seen);
    t.request(Array.from({ length: 10 }, (_, i) => item(i + 1)));
    expect(updates).toHaveBeenCalledTimes(HISTORIES_IN_FLIGHT);
    expect(features.every((f) => f === "sprintTimeline")).toBe(true);
    pending[0]?.resolve([{ rev: 1 }]);
    await flush();
    expect(updates).toHaveBeenCalledTimes(HISTORIES_IN_FLIGHT + 1);
    expect(t.history(1)).toEqual({ state: "ready", rev: 1, updates: [{ rev: 1 }] });
    expect(seen).toHaveBeenCalledWith({ kind: "history", id: 1 });
    expect(t.loading).toBe(9);
  });

  it("does not read an item again at the same revision, but does at a new one", async () => {
    const { t, pending, updates } = setup();
    t.setVisible(true);
    t.request([item(1)]);
    t.request([item(1)]);
    expect(updates).toHaveBeenCalledTimes(1);
    pending[0]?.resolve([]);
    await flush();
    t.request([item(1)]);
    expect(updates).toHaveBeenCalledTimes(1);
    t.request([item(1, 2)]);
    expect(updates).toHaveBeenCalledTimes(2);
  });

  it("keeps a failure on the item and carries on", async () => {
    const { t, pending } = setup();
    t.setVisible(true);
    t.request([item(1), item(2)]);
    pending[0]?.reject(new Error("boom"));
    pending[1]?.resolve([]);
    await flush();
    expect(t.history(1)).toEqual({ state: "error", message: "boom" });
    expect(t.history(2)?.state).toBe("ready");
    expect(t.loading).toBe(0);
  });

  it("refresh forgets the memory and drops what was in flight", async () => {
    const { t, pending, updates } = setup();
    t.setVisible(true);
    t.request([item(1)]);
    t.refresh();
    pending[0]?.resolve([{ rev: 1 }]);
    await flush();
    expect(t.history(1)).toBeUndefined();
    t.request([item(1)]);
    expect(updates).toHaveBeenCalledTimes(2);
  });

  it("keeps the answer on disk by item and revision", async () => {
    const kept = new Map<string, { data: unknown; metadata: Record<string, unknown> }>();
    const disk: DiskStore = {
      get: async (k) => kept.get(k) as never,
      put: async (k, data, metadata) => void kept.set(k, { data, metadata }),
    };
    const cache = new DiskCache(disk);
    const first = setup({ disk: cache });
    first.t.setVisible(true);
    first.t.request([item(1)]);
    await flush();
    first.pending[0]?.resolve([{ rev: 1 }]);
    await flush();
    expect([...kept.values()][0]?.metadata).toEqual({ rev: 1 });

    const second = setup({ disk: cache });
    second.t.setVisible(true);
    second.t.request([item(1)]);
    await flush();
    expect(second.updates).not.toHaveBeenCalled();
    expect(second.t.history(1)?.state).toBe("ready");

    second.t.request([item(1, 2)]);
    await flush();
    expect(second.updates).toHaveBeenCalledTimes(1);
  });
});

describe("pull request histories (014 T026)", () => {
  const ref = (id: number, fp = "c1|v1|0", closed = false) => ({
    key: `r/${id}`,
    repoId: "R",
    id,
    project: "P",
    fp,
    closed,
  });
  function prSetup(extra: Partial<TimelineDeps> = {}) {
    const calls = { threads: 0, iterations: 0, builds: 0, commits: 0 };
    const features: string[] = [];
    const gate: { release: () => void }[] = [];
    const read = (name: keyof typeof calls) => async () => {
      calls[name]++;
      features.push(currentFeature());
      await new Promise<void>((r) => gate.push({ release: r }));
      return [{ name }];
    };
    const s = setup({
      pr: {
        threads: read("threads"),
        iterations: read("iterations"),
        builds: read("builds"),
        commits: read("commits"),
      },
      ...extra,
    });
    const releaseAll = async () => {
      while (gate.length) gate.shift()?.release();
      await flush();
    };
    return { ...s, calls, features, releaseAll };
  }

  it("reads threads, iterations and builds once per PR, not while hidden, under sprintTimeline", async () => {
    const { t, calls, features, releaseAll } = prSetup();
    t.requestPrs([ref(1)]);
    await flush();
    expect(calls.threads).toBe(0);
    t.setVisible(true);
    t.requestPrs([ref(1)]);
    await flush();
    expect(calls).toEqual({ threads: 1, iterations: 1, builds: 1, commits: 0 });
    expect(features.every((f) => f === "sprintTimeline")).toBe(true);
    await releaseAll();
    expect(t.prHistory("r/1")).toMatchObject({ state: "ready", fp: "c1|v1|0" });
    t.requestPrs([ref(1)]);
    await flush();
    expect(calls.threads).toBe(1);
  });

  it("reads again when the last commit, the votes or the draft flag change", async () => {
    const { t, calls, releaseAll } = prSetup();
    t.setVisible(true);
    t.requestPrs([ref(1)]);
    await flush();
    await releaseAll();
    t.requestPrs([ref(1, "c2|v1|0")]);
    await flush();
    expect(calls.threads).toBe(2);
  });

  it("reads a closed PR once per session, whatever its fingerprint, and again after Refresh", async () => {
    const { t, calls, releaseAll } = prSetup();
    t.setVisible(true);
    t.requestPrs([ref(1, "a", true)]);
    await flush();
    await releaseAll();
    t.requestPrs([ref(1, "b", true)]);
    await flush();
    expect(calls.threads).toBe(1);
    t.refresh();
    t.requestPrs([ref(1, "b", true)]);
    await flush();
    expect(calls.threads).toBe(2);
  });

  it("reads the commits once on hover, and counts the PR reads in the 6 in flight", async () => {
    const { t, calls, releaseAll } = prSetup();
    t.setVisible(true);
    t.requestCommits(ref(1));
    t.requestCommits(ref(1));
    await flush();
    expect(calls.commits).toBe(1);
    await releaseAll();
    expect(t.commits("r/1")).toMatchObject({ state: "ready" });
    t.requestCommits(ref(1));
    await flush();
    expect(calls.commits).toBe(1);
    t.requestPrs(Array.from({ length: 8 }, (_, i) => ref(i + 10)));
    await flush();
    expect(calls.threads).toBe(HISTORIES_IN_FLIGHT);
  });

  it("keeps a failure on the PR and does not throw", async () => {
    const { t } = setup({
      pr: {
        threads: async () => {
          throw new Error("no");
        },
        iterations: async () => [],
        builds: async () => [],
        commits: async () => [],
      },
    });
    t.setVisible(true);
    t.requestPrs([ref(1)]);
    await flush();
    expect(t.prHistory("r/1")).toEqual({ state: "error", message: "no" });
    expect(t.loading).toBe(0);
  });

  it("keeps an answer on disk by PR and fingerprint", async () => {
    const kept = new Map<string, { data: unknown; metadata: Record<string, unknown> }>();
    const disk: DiskStore = {
      get: async (k) => kept.get(k) as never,
      put: async (k, data, metadata) => void kept.set(k, { data, metadata }),
    };
    const cache = new DiskCache(disk);
    const first = prSetup({ disk: cache });
    first.t.setVisible(true);
    first.t.requestPrs([ref(1)]);
    await flush();
    await first.releaseAll();
    expect([...kept.values()][0]?.metadata).toEqual({ fp: "c1|v1|0" });
    const second = prSetup({ disk: cache });
    second.t.setVisible(true);
    second.t.requestPrs([ref(1)]);
    await flush();
    expect(second.calls.threads).toBe(0);
    expect(second.t.prHistory("r/1")?.state).toBe("ready");
  });
});
