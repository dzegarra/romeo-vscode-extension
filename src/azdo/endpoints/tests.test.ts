import { describe, expect, it } from "vitest";
import { makeGateway } from "../../../test/support/fakeGateway";
import { iterationChanges } from "./pullRequests";
import { coverageCounts, coverageSummary, firstFailedTest, runStatistics, testRuns } from "./tests";

describe("iterationChanges (API-PR-5)", () => {
  const entries = (n: number) => ({ changeEntries: Array.from({ length: n }, () => ({})) });

  it("asks for one more than the limit and counts the entries", async () => {
    const { gateway, calls } = makeGateway([{ body: entries(3) }]);
    expect(await iterationChanges(gateway, "o", "r 1", 7, 2, 99)).toEqual({
      files: 3,
      capped: false,
    });
    const url = calls[0]!.url;
    expect(url.pathname).toBe(
      "/o/_apis/git/repositories/r%201/pullrequests/7/iterations/2/changes",
    );
    expect(url.searchParams.get("$top")).toBe("100");
  });

  it("more than the limit is capped; exactly the limit is not", async () => {
    const { gateway } = makeGateway([{ body: entries(100) }, { body: entries(99) }, { body: {} }]);
    expect(await iterationChanges(gateway, "o", "r", 7, 1, 99)).toEqual({
      files: 99,
      capped: true,
    });
    expect(await iterationChanges(gateway, "o", "r", 7, 1, 99)).toEqual({
      files: 99,
      capped: false,
    });
    expect(await iterationChanges(gateway, "o", "r", 7, 1, 99)).toEqual({
      files: 0,
      capped: false,
    });
  });
});

describe("testRuns, runStatistics, coverageSummary (API-TST-1 to 3)", () => {
  it("testRuns asks by the build uri; no tests is an empty list", async () => {
    const { gateway, calls } = makeGateway([
      { body: { count: 1, value: [{ id: 4, totalTests: 3, passedTests: 2 }] } },
      { body: { count: 0, value: [] } },
    ]);
    expect(await testRuns(gateway, "o", "My Project", 87)).toEqual([
      { id: 4, totalTests: 3, passedTests: 2 },
    ]);
    expect(calls[0]!.url.pathname).toBe("/o/My%20Project/_apis/test/runs");
    expect(calls[0]!.url.searchParams.get("buildUri")).toBe("vstfs:///Build/Build/87");
    expect(await testRuns(gateway, "o", "p", 85)).toEqual([]);
  });

  it("runStatistics: the Failed count, absent is 0", async () => {
    const { gateway, calls } = makeGateway([
      {
        body: {
          runStatistics: [
            { outcome: "Passed", count: 2 },
            { outcome: "Failed", count: 1 },
          ],
        },
      },
      { body: { runStatistics: [{ outcome: "Passed", count: 2 }] } },
    ]);
    expect(await runStatistics(gateway, "o", "p", 4)).toEqual({ failed: 1 });
    expect(calls[0]!.url.pathname).toBe("/o/p/_apis/test/runs/4/statistics");
    expect(await runStatistics(gateway, "o", "p", 4)).toEqual({ failed: 0 });
  });

  it("coverageSummary: the vstmr host, 7.1-preview.1, the Lines statistic as a percentage", async () => {
    const { gateway, calls } = makeGateway([
      {
        body: {
          coverageData: [
            {
              coverageStats: [
                { label: "Branches", total: 10, covered: 10 },
                { label: "Lines", total: 2, covered: 1 },
              ],
            },
          ],
        },
      },
      { body: { coverageData: [], coverageDetailedSummaryStatus: "noModulesFound" } },
    ]);
    expect(await coverageSummary(gateway, "o", "My Project", 87)).toBe(50);
    const url = calls[0]!.url;
    expect(url.host).toBe("vstmr.dev.azure.com");
    expect(url.pathname).toBe("/o/My%20Project/_apis/testresults/codecoverage");
    expect(url.searchParams.get("buildId")).toBe("87");
    expect(url.searchParams.get("api-version")).toBe("7.1-preview.1");
    expect(await coverageSummary(gateway, "o", "p", 85)).toBeUndefined();
  });

  it("coverageCounts: the percentage with the covered and total lines", async () => {
    const { gateway } = makeGateway([
      { body: { coverageData: [{ coverageStats: [{ label: "Lines", total: 8, covered: 6 }] }] } },
    ]);
    expect(await coverageCounts(gateway, "o", "p", 1)).toEqual({
      percent: 75,
      covered: 6,
      total: 8,
    });
  });
});

describe("firstFailedTest (API-TST-2)", () => {
  it("asks for one failed result and names it with its error", async () => {
    const { gateway, calls } = makeGateway([
      {
        body: {
          count: 1,
          value: [{ outcome: "Failed", testCase: { name: "adds" }, errorMessage: "boom\nstack" }],
        },
      },
      { body: { count: 0, value: [] } },
    ]);
    expect(await firstFailedTest(gateway, "o", "My Project", 4)).toEqual({
      name: "adds",
      error: "boom\nstack",
    });
    expect(calls[0]!.url.pathname).toBe("/o/My%20Project/_apis/test/runs/4/results");
    expect(calls[0]!.url.searchParams.get("outcomes")).toBe("Failed");
    expect(calls[0]!.url.searchParams.get("$top")).toBe("1");
    expect(await firstFailedTest(gateway, "o", "p", 4)).toBeUndefined();
  });
});
