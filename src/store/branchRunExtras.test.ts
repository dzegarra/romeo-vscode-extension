import { describe, expect, it, vi } from "vitest";
import type { Run } from "../core/branches/branchHealth";
import type { RunModel } from "../core/ci/pipelines";
import { BranchRunExtras } from "./branchRunExtras";
import type { BranchSnapshot } from "./branchRunsStore";

const NOW = Date.parse("2026-01-01T12:00:00Z");
const c = { org: "o", project: "p" };
const run = (id: number, result: "succeeded" | "failed", minutesAgo = 1): Run => ({
  id,
  pipeline: { id: 1, name: "CI" },
  branch: "main",
  reason: "batchedCI",
  status: "completed",
  result,
  webUrl: "u",
  queueTime: new Date(NOW - 60 * 60_000).toISOString(),
  finishTime: new Date(NOW - minutesAgo * 60_000).toISOString(),
});
const snap = (...runs: Run[]): BranchSnapshot => ({ runs }) as unknown as BranchSnapshot;
const flush = () => new Promise((r) => setTimeout(r, 0));
const cov = { percent: 80, covered: 8, total: 10 };

function make(coverage = vi.fn(async () => cov as typeof cov | undefined)) {
  const enrich = vi.fn(async (_c: unknown, runs: RunModel[]) =>
    runs.map((r) => ({ ...r, failedStep: "Build" })),
  );
  let now = NOW;
  const extras = new BranchRunExtras({ coverage, enrich, now: () => now });
  return { extras, coverage, enrich, setNow: (n: number) => (now = n) };
}

describe("BranchRunExtras", () => {
  it("reads reds and greens once and fires a change", async () => {
    const { extras, coverage, enrich } = make();
    const onChange = vi.fn();
    extras.onDidChange(onChange);
    const s = snap(run(1, "succeeded"), run(2, "failed"));
    extras.update(c, [s]);
    extras.update(c, [s]);
    await flush();
    extras.update(c, [s]);
    await flush();
    expect(coverage).toHaveBeenCalledTimes(1);
    expect(enrich).toHaveBeenCalledTimes(1);
    expect(extras.coverage(s).get(1)).toEqual(cov);
    expect(extras.details(s).get(2)?.failedStep).toBe("Build");
    expect(extras.coverage(snap(run(9, "failed"))).size).toBe(0);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("retries a recent green without coverage, then gives up after 15 minutes", async () => {
    const { extras, coverage, setNow } = make(vi.fn(async () => undefined));
    const s = snap(run(1, "succeeded", 1));
    extras.update(c, [s]);
    await flush();
    extras.update(c, [s]);
    await flush();
    expect(coverage).toHaveBeenCalledTimes(2);
    setNow(NOW + 20 * 60_000);
    extras.update(c, [s]);
    await flush();
    expect(coverage).toHaveBeenCalledTimes(2);
  });

  it("a failed read stays absent and is retried", async () => {
    const coverage = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValue(cov);
    const { extras } = make(coverage);
    const s = snap(run(1, "succeeded", 60));
    extras.update(c, [s]);
    await flush();
    expect(extras.coverage(s).size).toBe(0);
    extras.update(c, [s]);
    await flush();
    expect(extras.coverage(s).get(1)).toEqual(cov);
  });

  it("reads nothing without a connection; clear forgets", async () => {
    const { extras, coverage } = make();
    const s = snap(run(1, "succeeded"));
    extras.update(undefined, [s]);
    expect(coverage).not.toHaveBeenCalled();
    extras.update(c, [s]);
    await flush();
    extras.clear();
    expect(extras.coverage(s).size).toBe(0);
  });
});
