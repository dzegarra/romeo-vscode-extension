import { describe, expect, it } from "vitest";
import { ciPickEntries } from "./ciPicker";
import { ciRunGroups } from "./ciTooltip";
import type { RunModel } from "./pipelines";

const run = (o: Partial<RunModel>): RunModel => ({
  id: 1,
  pipeline: "CI",
  state: "succeeded",
  url: "https://x/r1",
  ...o,
});

describe("ciPickEntries", () => {
  it("a separator per group then its runs; failed tests open the tests tab", () => {
    const groups = ciRunGroups({
      pullRequestRuns: [
        {
          pullRequestId: 7,
          title: "T",
          sourceRefName: "refs/heads/f",
          run: run({
            state: "failed",
            tests: { total: 3, failed: 2, failedTests: [] },
          }),
        },
      ],
      mergeRuns: [{ pullRequestId: 5, title: "M", targetBranch: "main", run: run({ id: 2 }) }],
      branchRuns: [{ branch: "exp", run: run({ id: 3, url: "https://x/r3" }) }],
      currentBranch: "f",
    });
    const entries = ciPickEntries(groups, new Date());
    expect(entries.map((e) => e.label)).toEqual([
      "PR 7 · Current branch",
      "❌ CI · 2 tests failed",
      "AFTER MERGE · PR 5 merged into main",
      expect.stringMatching(/^✅ CI · /),
      "RUNS WITHOUT A PULL REQUEST · exp",
      expect.stringMatching(/^✅ CI · /),
    ]);
    expect(entries[1]?.url).toContain("build-test-results-tab");
    expect(entries[1]?.detail).toBe("T");
    expect(entries[5]?.url).toBe("https://x/r3");
  });
});
