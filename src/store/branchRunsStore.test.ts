import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { DiskCache, type DiskStore } from "../azdo/diskCache";
import type { CiBuild } from "../azdo/endpoints/builds";
import type { WatchedBranch } from "../core/branches/watched";
import type { SharedFetchRequest } from "../core/freshness/sharedFetch";
import { BranchRunsStore, RUNS_TOP, type BranchRunsDeps } from "./branchRunsStore";

const fixture = (name: string): CiBuild[] =>
  (
    JSON.parse(readFileSync(`test/fixtures/agile/builds/${name}`, "utf8")) as {
      value: CiBuild[];
    }
  ).value;

const SQUASH = fixture("branch-runs-main.json")[0]?.sourceVersion ?? "";
const conn = { org: "o", project: "P" };
const repo = { id: "R1", name: "agile" };
const main: WatchedBranch = { repository: repo, branch: "main", isBase: true };
const release: WatchedBranch = { repository: repo, branch: "release/2.0", isBase: false };
const MINUTE = 60_000;

function setup(
  overrides: Partial<BranchRunsDeps> = {},
  answer: () => CiBuild[] = () => fixture("branch-runs-main.json"),
) {
  const clock = { now: Date.parse("2026-12-03T20:30:00Z") };
  const records = new Map<string, { at: number; answer: unknown }>();
  const fetch = {
    run: async <T>(req: SharedFetchRequest<T>) => {
      const key = req.kind;
      const kept = records.get(key);
      if (!req.force && kept && clock.now - kept.at < req.intervalMs)
        return { answer: kept.answer as T, source: "record" as const, writtenAt: kept.at };
      const got = await req.fetch();
      records.set(key, { at: clock.now, answer: got.answer });
      return { ...got, source: "fetched" as const, writtenAt: clock.now };
    },
  };
  const builds = vi.fn(async (..._args: unknown[]) => answer());
  const timeline = vi.fn(async () => []);
  const commits = vi.fn(async () => [
    {
      commitId: SQUASH,
      comment: "Merged PR 7: Change seven",
      committer: { date: "2026-12-03T20:09:00Z" },
    },
    {
      commitId: "aaa1111",
      comment: "Merge pull request 8 from feature/x",
      committer: { date: "2026-12-03T20:08:00Z" },
    },
  ]);
  const store = new BranchRunsStore({
    fetch,
    builds,
    timeline,
    commits,
    now: () => clock.now,
    ...overrides,
  });
  store.setInterest("areas", true);
  const input = (branches = [main]) => ({
    connection: conn,
    branches,
    ignoredPipelines: [] as string[],
  });
  return { store, clock, builds, timeline, commits, input };
}

describe("BranchRunsStore", () => {
  it("reads a branch once a minute, with the 14 day window and the top of 100", async () => {
    const { store, clock, builds, input } = setup();
    await store.update(input());
    expect(builds).toHaveBeenCalledWith(
      "o",
      "P",
      "R1",
      "refs/heads/main",
      "2026-11-19T20:30:00.000Z",
      RUNS_TOP,
    );
    clock.now += 30_000;
    await store.update(input());
    expect(builds).toHaveBeenCalledTimes(1);
    clock.now += 31_000;
    await store.update(input());
    expect(builds).toHaveBeenCalledTimes(2);
  });

  it("reads each watched branch on its own", async () => {
    const { store, builds, input } = setup();
    await store.update(input([main, release]));
    expect(builds.mock.calls.map((c) => c[3])).toEqual([
      "refs/heads/main",
      "refs/heads/release/2.0",
    ]);
  });

  it("makes no read while the alert, the areas and the lanes are all off", async () => {
    const { store, builds, commits, input } = setup();
    store.setInterest("areas", false);
    await store.update(input());
    expect(builds).not.toHaveBeenCalled();
    expect(commits).not.toHaveBeenCalled();
    store.setInterest("alert", true);
    await store.update(input());
    expect(builds).toHaveBeenCalledTimes(1);
  });

  it("emits the health, the merges and the runs of each branch", async () => {
    const { store, input } = setup();
    const seen = vi.fn();
    store.onDidChange(seen);
    await store.update(input());
    const [snap] = store.snapshots;
    expect(seen).toHaveBeenCalledTimes(1);
    expect(snap?.status).toBe("known");
    expect(snap?.runs.map((r) => r.id)).toEqual([96, 95, 76, 28, 25, 20, 11, 1]);
    // Pipeline 8 failed on its first run: broken, by a run named by the squash commit it built
    expect(snap?.health.broken.map((p) => p.pipeline)).toHaveLength(1);
    expect(snap?.health.broken[0]?.brokenBy.pullRequestId).toBe(7);
    // The merge-commit form does not name a PR and does not break the read
    expect(snap?.merges.map((m) => m.pullRequestId)).toEqual([7]);
  });

  it("leaves the branch unknown when the read fails, and reads again next time", async () => {
    let fail = true;
    const { store, clock, input } = setup({}, () => {
      if (fail) throw new Error("503");
      return fixture("branch-runs-main.json");
    });
    await store.update(input());
    expect(store.snapshot("R1", "main")?.status).toBe("unknown");
    expect(store.snapshot("R1", "main")?.runs).toEqual([]);
    fail = false;
    clock.now += 1;
    await store.update(input());
    expect(store.snapshot("R1", "main")?.status).toBe("known");
  });

  it("drops what was known when a later read fails", async () => {
    let fail = false;
    const { store, clock, input } = setup({}, () => {
      if (fail) throw new Error("offline");
      return fixture("branch-runs-main.json");
    });
    await store.update(input());
    fail = true;
    clock.now += 2 * MINUTE;
    await store.update(input());
    expect(store.snapshot("R1", "main")?.status).toBe("unknown");
  });

  it("an empty answer is a known branch without runs", async () => {
    const { store, input } = setup({}, () => []);
    await store.update(input());
    const snap = store.snapshot("R1", "main");
    expect(snap?.status).toBe("known");
    expect(snap?.runs).toEqual([]);
    expect(snap?.health.broken).toEqual([]);
  });

  it("reads the commits of a finished run once, then from memory", async () => {
    const { store, clock, commits, input } = setup();
    await store.update(input());
    const first = commits.mock.calls.length;
    expect(first).toBeGreaterThan(0);
    clock.now += 2 * MINUTE;
    await store.update(input());
    expect(commits).toHaveBeenCalledTimes(first);
  });

  it("keeps the merges of a run on disk by run id", async () => {
    const kept = new Map<string, { data: unknown; metadata: Record<string, unknown> }>();
    const store: DiskStore = {
      get: async (k) => kept.get(k) as never,
      put: async (k, data, metadata) => void kept.set(k, { data, metadata }),
    };
    const disk = new DiskCache(store);
    const a = setup({ disk });
    await a.store.update(a.input());
    await new Promise((r) => setTimeout(r, 0));
    expect([...kept.keys()].some((k) => k.endsWith(":branchMerges:R1:96"))).toBe(true);
    const b = setup({ disk });
    await b.store.update(b.input());
    expect(b.commits).not.toHaveBeenCalled();
    expect(b.store.snapshot("R1", "main")?.merges.map((m) => m.pullRequestId)).toEqual([7]);
  });

  it("reads the timeline of a run going once a minute at most", async () => {
    const going = fixture("branch-runs-main.json").map((b, i) =>
      i === 0 ? { ...b, status: "inProgress", result: undefined, finishTime: undefined } : b,
    );
    const { store, clock, timeline, input } = setup({}, () => going);
    await store.update(input());
    expect(timeline).toHaveBeenCalledWith("o", "P", 96);
    clock.now += MINUTE - 1;
    await store.update(input());
    expect(timeline).toHaveBeenCalledTimes(1);
    clock.now += 2;
    await store.update(input());
    expect(timeline).toHaveBeenCalledTimes(2);
  });

  it("makes no timeline read when no run is going", async () => {
    const { store, timeline, input } = setup();
    await store.update(input());
    expect(timeline).not.toHaveBeenCalled();
  });
});
