import type { ListAnswer } from "../../core/answers";
import type { Gateway } from "../gateway";

// Test run and coverage endpoints (021 US2, API-TST-1 to 3), no logic. Read once per finished run.

const enc = encodeURIComponent;

/** One run of published test results (API-TST-1); it has no failed count of its own. */
export interface TestRun {
  id: number;
  totalTests: number;
  passedTests: number;
  notApplicableTests?: number;
}

/** The test runs a build published (API-TST-1); none is an empty list, not an error. */
export async function testRuns(
  gateway: Gateway,
  org: string,
  project: string,
  buildId: number,
): Promise<TestRun[]> {
  const a = await gateway.json<Partial<ListAnswer<TestRun>>>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/test/runs`,
    query: { buildUri: `vstfs:///Build/Build/${buildId}` },
    apiVersion: "7.1",
  });
  return a.value ?? [];
}

/** The tests of a run that failed (API-TST-2): an outcome with no tests is absent, so 0. */
export async function runStatistics(
  gateway: Gateway,
  org: string,
  project: string,
  runId: number,
): Promise<{ failed: number }> {
  const a = await gateway.json<{ runStatistics?: { outcome?: string; count?: number }[] }>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/test/runs/${runId}/statistics`,
    apiVersion: "7.1",
  });
  const failed = (a.runStatistics ?? [])
    .filter((s) => s.outcome === "Failed")
    .reduce((sum, s) => sum + (s.count ?? 0), 0);
  return { failed };
}

/** The first failed test of a run (API-TST-2): its name and error message; undefined when none. */
export async function firstFailedTest(
  gateway: Gateway,
  org: string,
  project: string,
  runId: number,
): Promise<{ name: string; error?: string } | undefined> {
  const a = await gateway.json<{
    value?: {
      testCaseTitle?: string;
      automatedTestName?: string;
      testCase?: { name?: string };
      errorMessage?: string;
    }[];
  }>({
    org,
    method: "GET",
    path: `/${enc(project)}/_apis/test/runs/${runId}/results`,
    query: { outcomes: "Failed", $top: 1 },
    apiVersion: "7.1",
  });
  const r = a.value?.[0];
  if (!r) return undefined;
  // The old card's title order (OLD/src/ci/runDetails.ts summarizeTests).
  const name = r.testCaseTitle ?? r.testCase?.name ?? r.automatedTestName ?? "Unnamed test";
  return { name, ...(r.errorMessage ? { error: r.errorMessage } : {}) };
}

/**
 * The line coverage of a build, 0 to 100 (API-TST-3, `vstmr` host); undefined when the build has
 * none (`coverageData` empty is not an error) or no "Lines" statistic.
 */
export async function coverageSummary(
  gateway: Gateway,
  org: string,
  project: string,
  buildId: number,
): Promise<number | undefined> {
  return (await coverageCounts(gateway, org, project, buildId))?.percent;
}

/** The same read as `coverageSummary`, with the covered and total lines. */
export async function coverageCounts(
  gateway: Gateway,
  org: string,
  project: string,
  buildId: number,
): Promise<{ percent: number; covered: number; total: number } | undefined> {
  const a = await gateway.json<{
    coverageData?: { coverageStats?: { label?: string; total?: number; covered?: number }[] }[];
  }>({
    org,
    method: "GET",
    baseUrl: `https://vstmr.dev.azure.com/${enc(org)}`,
    path: `/${enc(project)}/_apis/testresults/codecoverage`,
    query: { buildId },
    apiVersion: "7.1-preview.1",
  });
  let total = 0;
  let covered = 0;
  for (const d of a.coverageData ?? [])
    for (const s of d.coverageStats ?? [])
      if (s.label === "Lines") {
        total += s.total ?? 0;
        covered += s.covered ?? 0;
      }
  return total > 0
    ? { percent: Math.round((covered / total) * 1000) / 10, covered, total }
    : undefined;
}
