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
    expect(CHOSEN_KEY).toBe("ado.timeline.iterations");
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
