import { describe, expect, it } from "vitest";
import { finishedRunMessage, finishedRunSubject } from "./finishedRunMessage";
import type { RunModel } from "./pipelines";

const run = (o: Partial<RunModel>): RunModel => ({
  id: 72045,
  pipeline: "CI",
  state: "succeeded",
  url: "https://x/run",
  ...o,
});

describe("finishedRunMessage", () => {
  it("a passed run: tests, coverage, PR, work items, personal best and streak", () => {
    const m = finishedRunMessage(
      run({
        tests: { total: 95, failed: 0, failedTests: [] },
        coverage: { percent: 87.4, covered: 0, total: 0, delta: 3.2 },
      }),
      {
        subject: "PR 13713: Title",
        workItems: [{ id: 1234 }],
        newBest: true,
        streak: 4,
        target: 80,
      },
    );
    expect(m.text).toContain(
      "✅ CI run 72045 PASSED · 95 tests, coverage 87% 🔺 +3.2% · PR 13713: Title",
    );
    expect(m.text).toContain("WIs [#1234](command:romeo-azdo.details.open?%5B1234%5D)");
    expect(m.text.endsWith("New personal best! 4 PRs in a row above 80%.")).toBe(true);
    expect(m.warning).toBe(false);
  });

  it("no streak without a target", () => {
    const m = finishedRunMessage(run({}), { subject: "s", streak: 5 });
    expect(m.text).not.toContain("in a row");
  });

  it("a failed run names its tests, or its step and cause, and offers the tests", () => {
    const tests = finishedRunMessage(
      run({
        state: "failed",
        tests: {
          total: 9,
          failed: 5,
          failedTests: ["A", "B", "C"].map((title) => ({ title, file: "", error: "" })),
        },
      }),
      { subject: "PR 1" },
    );
    expect(tests.text).toBe("❌ CI run 72045 FAILED · 5 tests failed (A, B, C, +2 more) · PR 1");
    expect(tests.warning && tests.hasFailedTests).toBe(true);
    const step = finishedRunMessage(
      run({ state: "failed", failedStep: "Linting", failureCauses: ["no-unused-vars"] }),
      { subject: "PR 1" },
    );
    expect(step.text).toContain("at Linting: no-unused-vars");
    expect(step.hasFailedTests).toBe(false);
  });

  it("subjects", () => {
    const r = run({});
    expect(
      finishedRunSubject({ kind: "merge", pullRequestId: 7, targetBranch: "main", run: r }),
    ).toBe("Merge of PR 7 into main");
    expect(finishedRunSubject({ kind: "branch", branch: "x", run: r })).toBe("Branch x");
  });
});
