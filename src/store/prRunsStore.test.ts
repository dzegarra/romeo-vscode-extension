import { describe, expect, it, vi } from "vitest";
import type { CiBuild } from "../azdo/endpoints/builds";
import type { SharedFetchRequest } from "../core/freshness/sharedFetch";
import { PrRunsStore, toBuildRun, type PrRunsDeps, type PrRunsInput } from "./prRunsStore";

const MINUTE = 60_000;
const conn = { org: "o", project: "P" };

function build(id: number, pr: number, status: string, extra: Partial<CiBuild> = {}): CiBuild {
  return {
    id,
    status,
    ...(status === "completed" ? { result: "succeeded" } : {}),
    definition: { id: 7, name: "Build" },
    queueTime: "2026-12-03T10:00:00Z",
    startTime: "2026-12-03T10:01:00Z",
    sourceBranch: `refs/pull/${String(pr)}/merge`,
    reason: "pullRequest",
    _links: { web: { href: `https://runs/${String(id)}` } },
    ...extra,
  };
}

function setup(overrides: Partial<PrRunsDeps> = {}) {
  const clock = { now: Date.parse("2026-12-03T12:00:00Z") };
  const list = { runs: [build(1, 10, "completed")] };
  const records = new Map<string, { at: number; answer: unknown }>();
  const fetch = {
    run: async <T>(req: SharedFetchRequest<T>) => {
      const kept = records.get(req.kind);
      if (!req.force && kept && clock.now - kept.at < req.intervalMs)
        return { answer: kept.answer as T, source: "record" as const, writtenAt: kept.at };
      const got = await req.fetch();
      records.set(req.kind, { at: clock.now, answer: got.answer });
      return { ...got, source: "fetched" as const, writtenAt: clock.now };
    },
  };
  const deps = {
    fetch,
    projectBuilds: vi.fn(async (..._a: unknown[]) => list.runs),
    prBuilds: vi.fn(async (_o: string, _p: string, id: number) =>
      list.runs.filter((b) => b.sourceBranch === `refs/pull/${String(id)}/merge`),
    ),
    buildsByIds: vi.fn(async (_o: string, _p: string, ids: readonly number[]) =>
      list.runs.filter((b) => ids.includes(b.id)),
    ),
    succeededBuilds: vi.fn(async () => [
      build(90, 10, "completed", {
        startTime: "2026-12-03T09:00:00Z",
        finishTime: "2026-12-03T09:10:00Z",
      }),
    ]),
    timeline: vi.fn(async () => []),
    manualBuilds: vi.fn(async (..._a: unknown[]) => [] as CiBuild[]),
    pushBuilds: vi.fn(async (..._a: unknown[]) => [] as CiBuild[]),
    settings: () => ({ pollIntervalSeconds: 15, idlePollIntervalSeconds: 60, branchRunsHours: 24 }),
    now: () => clock.now,
    ...overrides,
  } satisfies PrRunsDeps;
  const store = new PrRunsStore(deps);
  const input = (extra: Partial<PrRunsInput> = {}): PrRunsInput => ({
    connection: conn,
    meId: "me",
    linkedIds: [],
    own: [{ id: 10, title: "Ten" }],
    ...extra,
  });
  return { store, deps, clock, list, input };
}

describe("PrRunsStore", () => {
  it("reads a PR once, then the idle project read is shared and the side reads follow their own interval", async () => {
    const { store, deps, clock, input } = setup();
    await store.setInput(input());
    expect(deps.prBuilds).toHaveBeenCalledTimes(1);
    expect(store.runsOf(10)[0]?.state).toBe("succeeded");
    clock.now += 60_000;
    await store.refresh();
    clock.now += 30_000;
    await store.refresh();
    // One project read (the second refresh), none of the third: the shared record is younger than the interval
    expect(deps.projectBuilds).toHaveBeenCalledTimes(1);
    expect(deps.buildsByIds).not.toHaveBeenCalled();
    store.dispose();
  });

  it("while a run goes asks only that run by id, with its usual duration and step cached", async () => {
    const { store, deps, clock, list, input } = setup();
    list.runs = [build(1, 10, "inProgress")];
    await store.setInput(input());
    const run = store.runsOf(10)[0];
    expect(run?.state).toBe("running");
    expect(run?.usualMs).toBe(10 * MINUTE);
    expect(store.hasActive).toBe(true);
    list.runs = [build(1, 10, "completed")];
    clock.now += 15_000;
    const finished = await store.refresh();
    expect(deps.buildsByIds).toHaveBeenCalledExactlyOnceWith("o", "P", [1]);
    expect(deps.projectBuilds).not.toHaveBeenCalled();
    expect(finished?.map((f) => f.kind)).toEqual(["pullRequest"]);
    expect(store.hasActive).toBe(false);
    expect(deps.succeededBuilds).toHaveBeenCalledTimes(1);
    store.dispose();
  });

  it("fires onDidChange at each refresh and onDidFinish when a run ends", async () => {
    const { store, list, input } = setup();
    list.runs = [build(1, 10, "inProgress")];
    const changes = vi.fn();
    const finished = vi.fn();
    store.onDidChange(changes);
    store.onDidFinish(finished);
    await store.setInput(input());
    expect(changes).toHaveBeenCalledTimes(1);
    expect(finished).not.toHaveBeenCalled();
    list.runs = [build(1, 10, "completed")];
    await store.tick();
    expect(changes).toHaveBeenCalledTimes(2);
    expect(finished).toHaveBeenCalledTimes(1);
    expect(finished.mock.calls[0]?.[0]).toMatchObject([{ kind: "pullRequest", pullRequestId: 10 }]);
    store.dispose();
  });

  it("reads manual runs of the user and the runs queued by the merge of an own PR", async () => {
    const { store, deps, input } = setup({
      manualBuilds: vi.fn(async () => [
        build(5, 0, "completed", {
          sourceBranch: "refs/heads/topic",
          reason: "manual",
          requestedFor: { id: "me", displayName: "Me" },
        }),
        build(6, 0, "completed", {
          sourceBranch: "refs/heads/other",
          reason: "manual",
          requestedFor: { id: "x", displayName: "X" },
        }),
        build(7, 10, "completed", {
          reason: "manual",
          requestedFor: { id: "me", displayName: "Me" },
        }),
      ]),
      pushBuilds: vi.fn(async () => [
        build(8, 0, "inProgress", {
          sourceBranch: "refs/heads/main",
          reason: "individualCI",
          triggerInfo: { "ci.message": "Merged PR 10: Ten" },
        }),
      ]),
    });
    await store.setInput(input());
    expect(store.snapshot.branchRuns.map((b) => [b.branch, b.run.id])).toEqual([["topic", 5]]);
    expect(store.snapshot.mergeRuns.map((m) => [m.pullRequestId, m.targetBranch])).toEqual([
      [10, "main"],
    ]);
    expect(deps.pushBuilds).toHaveBeenCalledTimes(1);
    expect(store.hasActive).toBe(true);
    store.dispose();
  });

  it("makes no side read when branchRunsHours is 0, and no push read without own PRs", async () => {
    const off = setup({
      settings: () => ({
        pollIntervalSeconds: 15,
        idlePollIntervalSeconds: 60,
        branchRunsHours: 0,
      }),
    });
    await off.store.setInput(off.input());
    expect(off.deps.manualBuilds).not.toHaveBeenCalled();
    off.store.dispose();
    const none = setup();
    await none.store.setInput(none.input({ own: [], linkedIds: [10] }));
    expect(none.deps.manualBuilds).toHaveBeenCalledTimes(1);
    expect(none.deps.pushBuilds).not.toHaveBeenCalled();
    none.store.dispose();
  });

  it("reads the side runs every minute while one goes and every 115 s otherwise", async () => {
    const side = { status: "inProgress" };
    const { store, deps, clock, input } = setup({
      manualBuilds: vi.fn(async () => [
        build(5, 0, side.status, {
          sourceBranch: "refs/heads/topic",
          reason: "manual",
          requestedFor: { id: "me" },
        }),
      ]),
    });
    await store.setInput(input());
    expect(deps.manualBuilds).toHaveBeenCalledTimes(1);
    clock.now += 30_000;
    await store.refresh();
    expect(deps.manualBuilds).toHaveBeenCalledTimes(1);
    clock.now += 30_000;
    side.status = "completed";
    await store.refresh();
    expect(deps.manualBuilds).toHaveBeenCalledTimes(2);
    clock.now += 100_000;
    await store.refresh();
    expect(deps.manualBuilds).toHaveBeenCalledTimes(2);
    clock.now += 15_000;
    await store.refresh();
    expect(deps.manualBuilds).toHaveBeenCalledTimes(3);
    store.dispose();
  });

  it("does nothing without a connection and forgets the runs", async () => {
    const { store, deps, input } = setup();
    await store.setInput(input());
    await store.setInput(input({ connection: undefined }));
    expect(await store.refresh()).toBeUndefined();
    expect(store.runsOf(10)).toEqual([]);
    expect(deps.prBuilds).toHaveBeenCalledTimes(1);
    store.dispose();
  });
});

describe("toBuildRun", () => {
  it("leaves out a build without a pipeline and keeps who queued it", () => {
    expect(toBuildRun({ id: 1 })).toBeUndefined();
    const run = toBuildRun(
      build(2, 3, "completed", { requestedFor: { uniqueName: "u@x", displayName: "U" } }),
    );
    expect(run?.requestedFor).toEqual({ displayName: "U", id: "u@x" });
    expect(run?.webUrl).toBe("https://runs/2");
  });
});
