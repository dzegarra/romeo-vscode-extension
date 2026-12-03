import { describe, expect, it, vi } from "vitest";
import type { BuildRun } from "./pipelines";
import {
  PullRequestRunsSync,
  RECENT_RUNS_MARGIN_MS,
  RECENT_RUNS_TOP,
  type PullRequestRunsSource,
} from "./pullRequestRunsSync";

const NOW = Date.parse("2026-11-03T12:00:00Z");
const MINUTE = 60 * 1000;

function build(
  id: number,
  pr: number,
  pipeline: number,
  queueTime: string,
  status: BuildRun["status"] = "completed",
): BuildRun {
  return {
    id,
    definition: { id: pipeline, name: `Pipeline ${String(pipeline)}` },
    status,
    result: status === "completed" ? "succeeded" : undefined,
    queueTime,
    webUrl: `https://runs/${String(id)}`,
    sourceBranch: `refs/pull/${String(pr)}/merge`,
  };
}

function source(runs: BuildRun[]) {
  const list = { runs };
  const api = {
    getPullRequestBuilds: vi.fn((pr: number) =>
      Promise.resolve(
        list.runs.filter((run) => run.sourceBranch === `refs/pull/${String(pr)}/merge`),
      ),
    ),
    getRecentPullRequestBuilds: vi.fn((since: Date, _top: number) =>
      Promise.resolve(
        list.runs.filter((run) => Date.parse(run.queueTime ?? "") >= since.getTime()),
      ),
    ),
    getBuildsByIds: vi.fn((ids: number[]) =>
      Promise.resolve(list.runs.filter((run) => ids.includes(run.id))),
    ),
  } satisfies PullRequestRunsSource;
  return { api, list };
}

const ids = (map: Map<number, BuildRun[]>, pr: number) => map.get(pr)?.map((run) => run.id);

describe("PullRequestRunsSync (Rule CI-POLL-1)", () => {
  it("reads each PR alone the first time, keeping the newest run of each pipeline", async () => {
    const { api } = source([
      build(1, 10, 1, "2026-11-03T10:00:00Z"),
      build(2, 10, 1, "2026-11-03T11:00:00Z"),
      build(3, 10, 2, "2026-11-03T11:00:00Z"),
      build(4, 20, 1, "2026-11-03T11:00:00Z"),
    ]);
    const runs = await new PullRequestRunsSync().load(api, [10, 20], NOW);
    expect(ids(runs, 10)).toEqual([2, 3]);
    expect(ids(runs, 20)).toEqual([4]);
    expect(api.getPullRequestBuilds).toHaveBeenCalledTimes(2);
  });

  it("idle: one project read for any number of PRs, no read by id", async () => {
    const { api, list } = source([
      build(1, 10, 1, "2026-11-03T10:00:00Z"),
      build(2, 20, 1, "2026-11-03T10:00:00Z"),
    ]);
    const sync = new PullRequestRunsSync();
    await sync.load(api, [10, 20], NOW);
    api.getPullRequestBuilds.mockClear();
    list.runs = [
      ...list.runs,
      build(4, 10, 1, new Date(NOW + 30 * 1000).toISOString(), "notStarted"),
    ];
    const runs = await sync.load(api, [10, 20], NOW + MINUTE);
    expect(api.getPullRequestBuilds).not.toHaveBeenCalled();
    expect(api.getBuildsByIds).not.toHaveBeenCalled();
    expect(api.getRecentPullRequestBuilds).toHaveBeenCalledExactlyOnceWith(
      new Date(NOW - RECENT_RUNS_MARGIN_MS),
      RECENT_RUNS_TOP,
    );
    expect(ids(runs, 10)).toEqual([4]);
    expect(sync.hasActive).toBe(true);
  });

  it("going: asks only the runs not finished, by id, and no project read", async () => {
    const { api, list } = source([
      build(1, 10, 1, "2026-11-03T10:00:00Z"),
      build(2, 20, 1, "2026-11-03T10:00:00Z", "inProgress"),
    ]);
    const sync = new PullRequestRunsSync();
    await sync.load(api, [10, 20], NOW);
    api.getRecentPullRequestBuilds.mockClear();
    list.runs = list.runs.map((run) => (run.id === 2 ? build(2, 20, 1, run.queueTime ?? "") : run));
    const runs = await sync.load(api, [10, 20], NOW + 15_000, "going");
    expect(api.getBuildsByIds).toHaveBeenCalledExactlyOnceWith([2]);
    expect(api.getRecentPullRequestBuilds).not.toHaveBeenCalled();
    expect(runs.get(20)?.[0]?.status).toBe("completed");
    expect(sync.hasActive).toBe(false);
  });

  it("going: a failed read keeps what is known", async () => {
    const { api } = source([build(2, 20, 1, "2026-11-03T10:00:00Z", "inProgress")]);
    const sync = new PullRequestRunsSync();
    await sync.load(api, [20], NOW);
    api.getBuildsByIds.mockRejectedValueOnce(new Error("offline"));
    const runs = await sync.load(api, [20], NOW + 15_000, "going");
    expect(runs.get(20)?.[0]?.status).toBe("inProgress");
  });

  it("reads the PRs alone when the new runs may be cut, or the project read failed", async () => {
    const { api } = source([10, 20, 30].map((pr) => build(pr, pr, 1, "2026-11-03T10:00:00Z")));
    const sync = new PullRequestRunsSync();
    await sync.load(api, [10, 20, 30], NOW);
    api.getPullRequestBuilds.mockClear();
    api.getRecentPullRequestBuilds.mockResolvedValueOnce(
      Array.from({ length: RECENT_RUNS_TOP }, (_, i) =>
        build(1000 + i, 99, 1, "2026-11-03T12:00:00Z"),
      ),
    );
    await sync.load(api, [10, 20, 30], NOW + MINUTE);
    expect(api.getPullRequestBuilds).toHaveBeenCalledTimes(3);
    api.getPullRequestBuilds.mockClear();
    api.getRecentPullRequestBuilds.mockRejectedValueOnce(new Error("offline"));
    await sync.load(api, [10, 20, 30], NOW + 2 * MINUTE);
    expect(api.getPullRequestBuilds).toHaveBeenCalledTimes(3);
  });

  it("reads a new PR alone, and leaves out a PR whose runs could not be read", async () => {
    const { api } = source([10, 20, 30, 40].map((pr) => build(pr, pr, 1, "2026-11-03T10:00:00Z")));
    const sync = new PullRequestRunsSync();
    await sync.load(api, [10, 20, 30], NOW);
    api.getPullRequestBuilds.mockClear();
    const runs = await sync.load(api, [10, 20, 30, 40], NOW + MINUTE);
    expect(api.getPullRequestBuilds).toHaveBeenCalledExactlyOnceWith(40);
    expect(ids(runs, 40)).toEqual([40]);
    api.getPullRequestBuilds.mockRejectedValueOnce(new Error("offline"));
    const failed = await sync.load(api, [50], NOW + 2 * MINUTE);
    expect(failed.has(50)).toBe(false);
  });

  it("keeps the start of the new runs at the last check where everything was read", async () => {
    const { api } = source([10, 20, 30].map((pr) => build(pr, pr, 1, "2026-11-03T10:00:00Z")));
    const sync = new PullRequestRunsSync();
    await sync.load(api, [10, 20, 30], NOW);
    api.getRecentPullRequestBuilds.mockRejectedValueOnce(new Error("offline"));
    api.getPullRequestBuilds.mockRejectedValueOnce(new Error("offline"));
    await sync.load(api, [10, 20, 30], NOW + MINUTE);
    await sync.load(api, [10, 20, 30], NOW + 2 * MINUTE);
    expect(api.getRecentPullRequestBuilds).toHaveBeenLastCalledWith(
      new Date(NOW - RECENT_RUNS_MARGIN_MS),
      RECENT_RUNS_TOP,
    );
  });
});
