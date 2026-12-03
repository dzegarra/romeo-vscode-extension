import { describe, expect, it } from "vitest";
import {
  branchHealth,
  branchStatusText,
  breakingRunText,
  brokenSince,
  finishedBranchRuns,
  finishedStates,
  incidentKey,
  newIncidents,
  progressText,
  rememberIncidents,
  STALE_PIPELINE_DAYS,
} from "./branchHealth";
import type { BranchMerge } from "./branchMerges";
import type { Run } from "./branchHealth";

const NOW = new Date("2026-10-22T12:00:00Z");

/** Run n of the CI pipeline on main, queued at 10:0n, finished at 10:3n; it built commit cN. */
const run = (id: number, overrides: Partial<Run> = {}): Run => ({
  id,
  pipeline: { id: 1, name: "CI" },
  branch: "refs/heads/main",
  reason: "individualCI",
  status: "completed",
  result: "succeeded",
  queueTime: `2026-10-22T10:0${id}:00Z`,
  finishTime: `2026-10-22T10:3${id}:00Z`,
  sourceVersion: `c${id}`,
  requestedFor: { id: "ana", displayName: "Ana" },
  webUrl: `https://build/${id}`,
  ...overrides,
});
const red = { result: "failed" } as const;
const going = { status: "inProgress", result: undefined, finishTime: undefined } as const;

/** The squash commit of run n is "Merged PR p: Change p". */
const merge = (id: number, pullRequestId: number): BranchMerge => ({
  pullRequestId,
  at: "2026-10-22T09:00:00Z",
  commit: `c${id}`,
  title: `Change ${pullRequestId}`,
});

const health = (runs: Run[], ignored: string[] = [], merges: BranchMerge[] = []) =>
  branchHealth(runs, "main", ignored, NOW, new Map(), merges);

describe("branchHealth", () => {
  it("is green when the last finished run succeeded", () => {
    expect(health([run(1, red), run(2)]).broken).toEqual([]);
  });

  it("is broken by the first failure after the last green run, not by the latest one", () => {
    const { broken } = health(
      [run(1), run(2, red), run(3, { result: "partiallySucceeded" })],
      [],
      [merge(3, 101), merge(2, 100)],
    );
    expect(broken).toEqual([
      expect.objectContaining({
        pipeline: "CI",
        run: expect.objectContaining({ id: 3, state: "partial" }),
        brokenBy: expect.objectContaining({
          runId: 2,
          pullRequestId: 100,
          message: "Change 100",
          requestedFor: "Ana",
        }),
        newRun: undefined,
      }),
    ]);
  });

  it("names a PR only when the run's commit is a squash commit 'Merged PR n: ...'", () => {
    const { broken } = health([run(1), run(2, red)], [], [merge(9, 100)]);
    expect(broken[0]?.brokenBy.pullRequestId).toBeUndefined();
    expect(broken[0]?.brokenBy.message).toBeUndefined();
    expect(breakingRunText(broken[0]!.brokenBy)).toBe("Run 2");
    // No merges read at all: same
    expect(health([run(1), run(2, red)]).broken[0]?.brokenBy.pullRequestId).toBeUndefined();
  });

  it("is cleared only by a success of the same pipeline", () => {
    const other = { pipeline: { id: 2, name: "Lint" } };
    // A green run of another pipeline, newer, does not clear the red one
    const { broken } = health([run(1), run(2, red), run(3, other)]);
    expect(broken.map((p) => p.pipeline)).toEqual(["CI"]);
    // Neither a canceled nor a running run of the same pipeline
    expect(
      health([run(1), run(2, red), run(3, { result: "canceled" }), run(4, going)]).broken,
    ).toHaveLength(1);
    // A success of the same pipeline does
    expect(health([run(1), run(2, red), run(3)]).broken).toEqual([]);
  });

  it("stays broken while a new run is going or after a canceled run, and says a run is going", () => {
    const { broken } = health([run(1), run(2, red), run(3, { result: "canceled" }), run(4, going)]);
    expect(broken).toEqual([
      expect.objectContaining({
        run: expect.objectContaining({ id: 2 }),
        newRun: expect.objectContaining({ runId: 4, state: "running", rerun: false }),
      }),
    ]);
  });

  it("describes the new run: queued or running, who queued it, and the median of the last green durations", () => {
    const { broken } = health([
      run(1, { startTime: "2026-10-22T10:01:00Z", finishTime: "2026-10-22T10:41:00Z" }),
      run(2, { startTime: "2026-10-22T10:02:00Z", finishTime: "2026-10-22T10:52:00Z" }),
      run(3, { startTime: "2026-10-22T10:03:00Z", finishTime: "2026-10-22T10:33:00Z" }),
      run(4, red),
      run(5, {
        status: "notStarted",
        result: undefined,
        requestedFor: { id: "d", displayName: "Dan" },
      }),
    ]);
    expect(broken[0]?.newRun).toEqual({
      runId: 5,
      url: "https://build/5",
      state: "queued",
      rerun: false,
      queueTime: "2026-10-22T10:05:00Z",
      startTime: undefined,
      requestedFor: "Dan",
      usualMs: 40 * 60 * 1000,
    });
  });

  it("stays broken, with the same culprit, while the failed jobs of a run are re-run (same id)", () => {
    const known = finishedStates([run(5), run(6, red)], new Map());
    const rerun = [run(5), run(6, going)];
    expect(branchHealth(rerun, "main", [], NOW, known).broken).toEqual([
      expect.objectContaining({
        run: expect.objectContaining({ id: 6, state: "failed" }),
        newRun: expect.objectContaining({ runId: 6, rerun: true }),
      }),
    ]);
    // A cold start during the re-run looks green until it finishes
    expect(branchHealth(rerun, "main", [], NOW).broken).toEqual([]);
    expect(finishedStates(rerun, known).get(6)).toBe("failed");
  });

  it("keeps the culprit when an older failure of the streak is re-run", () => {
    const known = finishedStates([run(5), run(6, red), run(7, red)], new Map());
    const rerun = [run(5), run(6, going), run(7, red)];
    const [pipeline] = branchHealth(rerun, "main", [], NOW, known).broken;
    expect(pipeline?.brokenBy.runId).toBe(6);
    expect(incidentKey(pipeline!, "main")).toBe(
      incidentKey(health([run(5), run(6, red), run(7, red)]).broken[0]!, "main"),
    );
  });

  it("takes the oldest failure known when no green run is in reach", () => {
    const { broken } = health([run(1, red), run(2, red)]);
    expect(broken.map((p) => p.brokenBy.runId)).toEqual([1]);
  });

  it("ignores other branches and ignored pipelines (any case)", () => {
    const { broken } = health(
      [
        run(1, { ...red, branch: "develop" }),
        run(2, { ...red, pipeline: { id: 2, name: "Nightly-E2E" } }),
      ],
      [" nightly-e2e "],
    );
    expect(broken).toEqual([]);
  });

  it("reads the branch as a short name or as a ref", () => {
    expect(health([run(1, { ...red, branch: "main" })]).broken).toHaveLength(1);
    expect(health([run(1, red)]).broken).toHaveLength(1);
  });

  it("never breaks for a pipeline silent for 14 days", () => {
    const old = (days: number) => {
      const at = new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
      return run(1, { ...red, queueTime: at, finishTime: at });
    };
    expect(STALE_PIPELINE_DAYS).toBe(14);
    expect(health([old(15)]).broken).toEqual([]);
    expect(health([old(13)]).broken).toHaveLength(1);
  });

  it("lists every broken pipeline by name, the time from the earliest break", () => {
    const result = health([run(5, { ...red, pipeline: { id: 2, name: "Lint" } }), run(3, red)]);
    expect(result.broken.map((p) => p.pipeline)).toEqual(["CI", "Lint"]);
    expect(brokenSince(result)).toBe("2026-10-22T10:33:00Z");
  });
});

describe("alarm texts", () => {
  it("names the branch, the PR that broke it, the time and a running fix", () => {
    expect(branchStatusText(health([run(1), run(2, red)], [], [merge(2, 100)]), NOW)).toBe(
      "$(flame) main broken · PR 100 · 1h 28m",
    );
    expect(
      branchStatusText(
        health([run(2, red), run(3, { status: "notStarted", result: undefined })]),
        NOW,
      ),
    ).toBe("$(flame) main broken · 1h 28m · $(sync~spin)");
  });

  it("never says develop: the branch is the watched one", () => {
    const { broken } = health([run(1, red)]);
    expect(branchStatusText({ branch: "release/9", broken }, NOW)).toContain("release/9 broken");
  });

  it("describes the run that broke it", () => {
    expect(
      breakingRunText({
        runId: 1,
        url: "",
        pullRequestId: 100,
        message: "Fix",
        requestedFor: "Ana",
      }),
    ).toBe("PR 100: Fix (completed by Ana)");
    expect(breakingRunText({ runId: 1, url: "", message: "Bump" })).toBe("Push: Bump");
    expect(breakingRunText({ runId: 7, url: "" })).toBe("Run 7");
  });
});

describe("incidents", () => {
  it("tells each incident once: a later failure of the same red streak is not new", () => {
    const first = health([run(1), run(2, red)]);
    const notified = rememberIncidents([], newIncidents(first, []), "main");
    expect(notified).toEqual([incidentKey(first.broken[0]!, "main")]);
    expect(newIncidents(health([run(1), run(2, red), run(3, red)]), notified)).toEqual([]);
    // Green again, then broken by another run: a new incident
    const again = health([run(1), run(2, red), run(3), run(4, red)]);
    expect(newIncidents(again, notified).map((p) => incidentKey(p, "main"))).toEqual(["main:1:4"]);
  });

  it("keeps only the latest keys", () => {
    const keys = Array.from({ length: 60 }, (_, index) => `main:1:${index}`);
    const { broken } = health([run(1, red)]);
    const remembered = rememberIncidents(keys, broken, "main");
    expect(remembered).toHaveLength(50);
    expect(remembered.at(-1)).toBe("main:1:1");
  });
});

describe("finishedBranchRuns", () => {
  it("lists the finished, not canceled runs of the branch, oldest first, with the commit each built", () => {
    const runs = finishedBranchRuns(
      [
        run(2, { sourceVersion: "bbd411be" }),
        run(1, red),
        run(3, going),
        run(4, { result: "canceled" }),
      ],
      "main",
      [],
    );
    expect(runs.map((r) => [r.runId, r.red, r.sourceVersion])).toEqual([
      [1, true, "c1"],
      [2, false, "bbd411be"],
    ]);
  });
});

describe("progressText", () => {
  it("names the stage when the pipeline has stages, and an agent wait", () => {
    expect(
      progressText({ step: "Run tests", stage: "Test", index: 2, total: 5, waiting: false }),
    ).toBe("Test › Run tests · step 2 of 5");
    expect(progressText({ step: "Run tests", index: 20, total: 43, waiting: false })).toBe(
      "Run tests · step 20 of 43",
    );
    expect(progressText({ step: "", index: 0, total: 0, waiting: true })).toBe(
      "Waiting for an agent",
    );
    expect(progressText(undefined)).toBeUndefined();
  });
});
