import { describe, expect, it, vi } from "vitest";
import type { RunModel } from "../core/ci/pipelines";
import type { FinishedRun } from "../core/ci/runsPolling";
import { CoverageRecordsStore } from "./coverageRecordsStore";
import { NOTIFIED_RUNS_KEY, RunNotifications } from "./runNotifications";

const run = (o: Partial<RunModel> = {}): RunModel => ({
  id: 10,
  pipeline: "CI",
  state: "succeeded",
  url: "https://x/run/10",
  ...o,
});
const pr = (r: RunModel, id = 7): FinishedRun => ({
  kind: "pullRequest",
  pullRequestId: id,
  run: r,
});

function setup(enabled = true) {
  const store = new Map<string, unknown>();
  const state = {
    get: <T>(k: string, f: T) => (store.has(k) ? (store.get(k) as T) : f),
    update: vi.fn(async (k: string, v: unknown) => void store.set(k, v)),
  };
  const calls: string[] = [];
  const show = vi.fn(async (_text: string, _warning: boolean, _buttons: string[]) => {
    calls.push(`show:${(store.get(NOTIFIED_RUNS_KEY) as number[] | undefined)?.join(",")}`);
    return undefined;
  });
  const open = vi.fn();
  const n = new RunNotifications({
    state,
    enabled: () => enabled,
    records: new CoverageRecordsStore(state),
    scope: () => "o/p",
    isMine: () => true,
    title: () => "Title",
    workItems: () => [{ id: 5, type: "Bug" }],
    thresholds: () => ({ target: 80 }),
    ui: { show, open },
  });
  return { n, show, open, calls, state };
}

describe("RunNotifications", () => {
  it("writes the run id before showing, and shows a run once", async () => {
    const t = setup();
    await t.n.handle([pr(run())]);
    await t.n.handle([pr(run())]);
    expect(t.show).toHaveBeenCalledTimes(1);
    expect(t.calls).toEqual(["show:10"]);
  });

  it("says the personal best and the streak with a target", async () => {
    const t = setup();
    await t.n.handle([
      pr(run({ id: 1, coverage: { percent: 85, covered: 0, total: 0 } }), 1),
      pr(run({ id: 2, coverage: { percent: 90, covered: 0, total: 0 } }), 2),
    ]);
    const text = t.show.mock.calls[1]?.[0] as string;
    expect(text).toContain("New personal best!");
    expect(text).toContain("2 PRs in a row above 80%.");
  });

  it("off: no message, but the records are kept", async () => {
    const t = setup(false);
    await t.n.handle([pr(run({ coverage: { percent: 85, covered: 0, total: 0 } }))]);
    expect(t.show).not.toHaveBeenCalled();
    expect(t.state.update).toHaveBeenCalledTimes(1);
  });

  it("a failure with tests offers Show Tests and opens the tests tab", async () => {
    const t = setup();
    t.show.mockResolvedValueOnce("Show Tests" as never);
    await t.n.handle([
      pr(run({ state: "failed", tests: { total: 3, failed: 1, failedTests: [] } })),
    ]);
    await Promise.resolve();
    await Promise.resolve();
    expect(t.show.mock.calls[0]?.[1]).toBe(true);
    expect(t.show.mock.calls[0]?.[2]).toEqual(["Open run", "Show Tests"]);
    expect(t.open).toHaveBeenCalledWith(expect.stringContaining("build-test-results-tab"));
  });
});
