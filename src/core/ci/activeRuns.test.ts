import { describe, expect, it, vi } from "vitest";
import {
  ActiveRunsLoader,
  runProgress,
  STEP_TTL_MS,
  USUAL_TTL_MS,
  type ProgressRecord,
} from "./activeRuns";
import type { BuildRun, RunModel } from "./pipelines";

const MINUTE = 60 * 1000;

function green(id: number, minutes: number): BuildRun {
  const start = Date.parse("2026-11-10T08:00:00Z");
  return {
    id,
    status: "completed",
    result: "succeeded",
    definition: { id: 5, name: "User-Interface-PR-Pipeline" },
    startTime: new Date(start).toISOString(),
    finishTime: new Date(start + minutes * MINUTE).toISOString(),
    webUrl: "",
  } as BuildRun;
}

const timeline: ProgressRecord[] = [
  { id: "job", type: "Job", name: "Build", state: "inProgress" },
  { id: "a", parentId: "job", type: "Task", name: "Checkout", state: "completed", order: 1 },
  {
    id: "b",
    parentId: "job",
    type: "Task",
    name: "Run tests",
    state: "inProgress",
    order: 2,
    startTime: "x",
  },
  { id: "c", parentId: "job", type: "Task", name: "Publish", state: "pending", order: 3 },
] as ProgressRecord[];

function source() {
  return {
    getSucceededPullRequestBuilds: vi.fn(() =>
      Promise.resolve([green(1, 30), green(2, 40), green(3, 50)]),
    ),
    getBuildTimeline: vi.fn(() => Promise.resolve(timeline)),
  };
}

const run = (state: RunModel["state"], id = 10): RunModel => ({
  id,
  pipeline: "User-Interface-PR-Pipeline",
  definitionId: 5,
  state,
  url: "",
  startTime: "2026-11-10T09:00:00Z",
});

describe("ActiveRunsLoader", () => {
  it("gives a running run the usual duration of its pipeline and, when asked, its step", async () => {
    const loader = new ActiveRunsLoader();
    const src = source();
    const [withStep] = await loader.enrich(src, [run("running")], true, 0);
    expect(withStep?.usualMs).toBe(40 * MINUTE);
    expect(withStep?.progress).toMatchObject({
      step: "Run tests",
      index: 2,
      total: 3,
      waiting: false,
    });
    const [without] = await loader.enrich(src, [run("running", 11)], false, 0);
    expect(without?.progress).toBeUndefined();
    expect(src.getBuildTimeline).toHaveBeenCalledTimes(1);
  });

  it("leaves queued and finished runs alone", async () => {
    const loader = new ActiveRunsLoader();
    const src = source();
    const runs = [run("queued"), run("succeeded", 11)];
    expect(await loader.enrich(src, runs, true, 0)).toEqual(runs);
    expect(src.getSucceededPullRequestBuilds).not.toHaveBeenCalled();
    expect(src.getBuildTimeline).not.toHaveBeenCalled();
  });

  it("reads the usual duration once an hour per pipeline and the step once a minute per run", async () => {
    const loader = new ActiveRunsLoader();
    const src = source();
    await loader.enrich(src, [run("running", 10), run("running", 11)], true, 0);
    await loader.enrich(src, [run("running", 10), run("running", 11)], true, STEP_TTL_MS - 1);
    expect(src.getSucceededPullRequestBuilds).toHaveBeenCalledTimes(1);
    expect(src.getBuildTimeline).toHaveBeenCalledTimes(2);
    await loader.enrich(src, [run("running", 10)], true, STEP_TTL_MS);
    expect(src.getBuildTimeline).toHaveBeenCalledTimes(3);
    await loader.enrich(src, [run("running", 10)], true, USUAL_TTL_MS);
    expect(src.getSucceededPullRequestBuilds).toHaveBeenCalledTimes(2);
  });

  it("keeps the last values when a read fails", async () => {
    const loader = new ActiveRunsLoader();
    const src = source();
    await loader.enrich(src, [run("running")], true, 0);
    src.getBuildTimeline.mockRejectedValue(new Error("offline"));
    src.getSucceededPullRequestBuilds.mockRejectedValue(new Error("offline"));
    const [kept] = await loader.enrich(src, [run("running")], true, USUAL_TTL_MS);
    expect(kept?.usualMs).toBe(40 * MINUTE);
    expect(kept?.progress?.step).toBe("Run tests");
  });
});

describe("runProgress", () => {
  const rec = (r: Partial<ProgressRecord> & { name: string }): ProgressRecord => ({
    type: "Task",
    ...r,
  });
  it("names the task in progress, its position and its stage", () => {
    const records = [
      rec({ id: "s", type: "Stage", name: "Lint" }),
      rec({ id: "j", type: "Job", name: "job", parentId: "s", state: "inProgress" }),
      rec({ id: "t1", name: "Checkout", parentId: "j", order: 1, state: "completed" }),
      rec({
        id: "t2",
        name: "Run lint",
        parentId: "j",
        order: 2,
        state: "inProgress",
        startTime: "2026-10-21T10:00:00Z",
      }),
    ];
    expect(runProgress(records)).toEqual({
      step: "Run lint",
      stage: "Lint",
      index: 2,
      total: 2,
      waiting: false,
    });
  });
  it("waits for an agent while a job has no task going, and is undefined when nothing runs", () => {
    expect(runProgress([rec({ type: "Job", name: "job", state: "pending" })])?.waiting).toBe(true);
    expect(runProgress([])).toBeUndefined();
  });
});
