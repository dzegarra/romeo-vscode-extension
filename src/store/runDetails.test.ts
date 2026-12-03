import { describe, expect, it, vi } from "vitest";
import type { RunModel } from "../core/ci/pipelines";
import { RunDetailsReader, type RunDetailsDeps } from "./runDetails";

const run = (o: Partial<RunModel>): RunModel => ({
  id: 5,
  pipeline: "CI",
  state: "failed",
  url: "u",
  ...o,
});
const c = { org: "o", project: "p" };
const deps = (o: Partial<RunDetailsDeps> = {}): RunDetailsDeps => ({
  testRuns: vi.fn(async () => []),
  runStatistics: vi.fn(async () => ({ failed: 0 })),
  failedTest: vi.fn(async () => undefined),
  coverage: vi.fn(async () => undefined),
  timeline: vi.fn(async () => []),
  ...o,
});

describe("RunDetailsReader", () => {
  it("failed tests: counts and the first failure, read once", async () => {
    const d = deps({
      testRuns: vi.fn(async () => [{ id: 9, totalTests: 10, passedTests: 7 }]),
      runStatistics: vi.fn(async () => ({ failed: 3 })),
      failedTest: vi.fn(async () => ({ name: "A", error: "boom\nstack" })),
    });
    const reader = new RunDetailsReader(d);
    const [out] = await reader.enrich(c, [run({})]);
    expect(out?.tests).toEqual({
      total: 10,
      failed: 3,
      failedTests: [{ title: "A", file: "", error: "boom" }],
    });
    await reader.enrich(c, [run({})]);
    expect(d.testRuns).toHaveBeenCalledTimes(1);
  });

  it("a failure without tests names the failed step and its error", async () => {
    const d = deps({
      timeline: vi.fn(async () => [
        {
          id: "1",
          name: "Linting",
          type: "Task",
          result: "failed",
          order: 1,
          issues: [{ type: "error", message: "bad thing" }],
        } as never,
      ]),
    });
    const [out] = await new RunDetailsReader(d).enrich(c, [run({})]);
    expect(out?.failedStep).toBe("Linting");
    expect(out?.failureCauses).toEqual(["bad thing"]);
  });

  it("coverage on a succeeded run; an unreadable run stays as it is and is tried again", async () => {
    const d = deps({ coverage: vi.fn(async () => 88) });
    const [ok] = await new RunDetailsReader(d).enrich(c, [run({ state: "succeeded" })]);
    expect(ok?.coverage?.percent).toBe(88);
    const bad = deps({ testRuns: vi.fn().mockRejectedValue(new Error("x")) });
    const reader = new RunDetailsReader(bad);
    expect((await reader.enrich(c, [run({})]))[0]).toEqual(run({}));
    await reader.enrich(c, [run({})]);
    expect(bad.testRuns).toHaveBeenCalledTimes(2);
  });

  it("running runs are not read", async () => {
    const d = deps();
    await new RunDetailsReader(d).enrich(c, [run({ state: "running" })]);
    expect(d.testRuns).not.toHaveBeenCalled();
  });
});
