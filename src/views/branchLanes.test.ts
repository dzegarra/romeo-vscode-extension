import { describe, expect, it, vi } from "vitest";
import type { CiBuild } from "../azdo/endpoints/builds";
import type { Axis } from "../core/timeline/types";
import type { BranchSnapshot } from "../store/branchRunsStore";
import { toRun } from "../store/branchRunsStore";
import { BranchLanes, type BranchLanesDeps } from "./branchLanes";

const DAY = 86_400_000;
const T0 = Date.parse("2026-11-02T00:00:00Z");
const axis = {
  days: Array.from({ length: 5 }, (_, i) => ({ startMs: T0 + i * DAY, endMs: T0 + (i + 1) * DAY })),
} as unknown as Axis;

const build = (id: number, day: number, result = "succeeded"): CiBuild =>
  ({
    id,
    definition: { id: 1, name: "CI" },
    queueTime: new Date(T0 + (day - 0.1) * DAY).toISOString(),
    finishTime: new Date(T0 + day * DAY).toISOString(),
    status: "completed",
    result,
    sourceBranch: "refs/heads/main",
    sourceVersion: `c${id}`,
  }) as unknown as CiBuild;

const repo = (id: string, name: string) => ({ id, name });
const snapshot = (id: string, name: string): BranchSnapshot => ({
  repository: repo(id, name),
  branch: "main",
  isBase: true,
  status: "known",
  runs: [build(1, 0.5), build(2, 1.5, "failed")].flatMap((b) => toRun(b) ?? []),
  health: { branch: "main", broken: [] },
  merges: [],
  progress: new Map(),
  known: new Map(),
});

function deps(over: Partial<BranchLanesDeps> = {}): BranchLanesDeps {
  return {
    connection: () => ({ org: "o", project: "p" }),
    snapshots: () => [],
    watched: () => [{ repository: repo("r1", "web"), branch: "main", isBase: true }],
    ignoredPipelines: () => [],
    builds: vi.fn(() => Promise.resolve([build(1, 0.5), build(2, 1.5, "failed")])),
    commits: vi.fn(() => Promise.resolve([])),
    ...over,
  };
}

describe("BranchLanes", () => {
  it("draws the sprint going on from the store, naming the repository when there are several", () => {
    const d = deps({
      now: () => T0 + 2 * DAY,
      snapshots: () => [snapshot("r1", "web"), snapshot("r2", "api")],
    });
    const lanes = new BranchLanes(d).lanes(axis);
    expect(lanes.map((l) => l.label)).toEqual(["Pipelines on web: main", "Pipelines on api: main"]);
    expect(lanes[0]?.spans.map((s) => s.red)).toEqual([false, true]);
    expect(d.builds).not.toHaveBeenCalled();
    expect(
      new BranchLanes(deps({ now: () => T0 + 2 * DAY, snapshots: () => [snapshot("r1", "web")] }))
        .lanes(axis)
        .map((l) => l.label),
    ).toEqual(["Pipelines on main"]);
  });

  it("leaves out an unknown or run-less branch and an ignored pipeline", () => {
    const empty = { ...snapshot("r1", "web"), runs: [] };
    const unknown = { ...snapshot("r2", "api"), status: "unknown" as const };
    const lanes = new BranchLanes(
      deps({ now: () => T0 + 2 * DAY, snapshots: () => [empty, unknown] }),
    ).lanes(axis);
    expect(lanes).toEqual([]);
    const ignored = new BranchLanes(
      deps({
        now: () => T0 + 2 * DAY,
        snapshots: () => [snapshot("r1", "web")],
        ignoredPipelines: () => ["CI"],
      }),
    ).lanes(axis);
    expect(ignored[0]?.spans).toEqual([]);
  });

  it("reads a past sprint once, then draws it from what it holds", async () => {
    const d = deps({ now: () => T0 + 30 * DAY });
    const source = new BranchLanes(d);
    const changed = vi.fn();
    source.onDidChange(changed);
    expect(source.lanes(axis)).toEqual([]);
    await vi.waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
    expect(source.lanes(axis)[0]?.spans.length).toBeGreaterThan(0);
    source.lanes(axis);
    expect(d.builds).toHaveBeenCalledTimes(1);
    expect(d.commits).toHaveBeenCalledTimes(1);
    expect(d.builds).toHaveBeenCalledWith(
      "o",
      "p",
      "r1",
      "refs/heads/main",
      new Date(T0).toISOString(),
      500,
      new Date(T0 + 5 * DAY).toISOString(),
    );
  });

  it("keeps a past sprint on disk and reads it from there next time", async () => {
    const store = new Map<string, unknown>();
    const disk = {
      readThrough: vi.fn(async ({ key, read }: { key?: string; read: () => Promise<unknown> }) => {
        if (key && store.has(key)) return store.get(key);
        const value = await read();
        if (key) store.set(key, value);
        return value;
      }),
    };
    const d = deps({ now: () => T0 + 30 * DAY, disk: disk as unknown as BranchLanesDeps["disk"] });
    const first = new BranchLanes(d);
    first.lanes(axis);
    await vi.waitFor(() => expect(store.size).toBe(1));
    const second = new BranchLanes(d);
    const changed = vi.fn();
    second.onDidChange(changed);
    second.lanes(axis);
    await vi.waitFor(() => expect(changed).toHaveBeenCalled());
    expect(d.builds).toHaveBeenCalledTimes(1);
  });

  it("draws nothing without a connection or a failed read", async () => {
    expect(new BranchLanes(deps({ connection: () => undefined })).lanes(axis)).toEqual([]);
    const failing = deps({
      now: () => T0 + 30 * DAY,
      builds: () => Promise.reject(new Error("x")),
    });
    const source = new BranchLanes(failing);
    expect(source.lanes(axis)).toEqual([]);
    await Promise.resolve();
    expect(source.lanes(axis)).toEqual([]);
  });
});
