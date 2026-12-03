import { failedTaskOf, firstMessageLine } from "../core/ci/failure";
import type { RunModel } from "../core/ci/pipelines";
import type { TimelineRecord } from "../core/pullRequests/ciLog";

// The tests, coverage and failure cause of finished runs (021's facts, read when a run finishes so
// the notification and the tooltips have them). A finished run never changes: each is read once
// and kept; a part that fails to read stays absent and is tried again at the next call.

export interface RunDetailsDeps {
  testRuns: (
    org: string,
    project: string,
    buildId: number,
  ) => Promise<
    { id: number; totalTests: number; passedTests: number; notApplicableTests?: number }[]
  >;
  runStatistics: (org: string, project: string, runId: number) => Promise<{ failed: number }>;
  failedTest: (
    org: string,
    project: string,
    runId: number,
  ) => Promise<{ name: string; error?: string } | undefined>;
  coverage: (org: string, project: string, buildId: number) => Promise<number | undefined>;
  timeline: (org: string, project: string, buildId: number) => Promise<TimelineRecord[]>;
}

type Parts = Pick<RunModel, "tests" | "coverage" | "failedStep" | "failureCauses">;
const KEPT = 300;

export class RunDetailsReader {
  private readonly kept = new Map<number, Parts>();

  constructor(private readonly deps: RunDetailsDeps) {}

  clear(): void {
    this.kept.clear();
  }

  /** The runs with what is known of the finished ones (tests, coverage, why it failed). */
  async enrich(
    connection: { org: string; project: string },
    runs: readonly RunModel[],
  ): Promise<RunModel[]> {
    return Promise.all(
      runs.map(async (run) => {
        if (run.state === "queued" || run.state === "running" || run.state === "canceled")
          return run;
        let parts = this.kept.get(run.id);
        if (!parts) {
          parts = await this.read(connection, run);
          if (parts) {
            this.kept.set(run.id, parts);
            if (this.kept.size > KEPT) this.kept.delete(this.kept.keys().next().value as number);
          }
        }
        return parts ? { ...run, ...parts } : run;
      }),
    );
  }

  private async read(
    { org, project }: { org: string; project: string },
    run: RunModel,
  ): Promise<Parts | undefined> {
    const d = this.deps;
    try {
      const parts: Parts = {};
      const tests = await d.testRuns(org, project, run.id);
      const counted = tests.map((t) => ({
        id: t.id,
        total: t.totalTests - (t.notApplicableTests ?? 0),
        passed: t.passedTests,
      }));
      const total = counted.reduce((n, t) => n + t.total, 0);
      if (total > 0) {
        const withFailures = counted.filter((t) => t.total > t.passed);
        const stats = await Promise.all(
          withFailures.map((t) => d.runStatistics(org, project, t.id)),
        );
        const failed = stats.reduce((n, s) => n + s.failed, 0);
        const failedRunId = withFailures[stats.findIndex((s) => s.failed > 0)]?.id;
        const first =
          failed > 0 && failedRunId !== undefined
            ? await d.failedTest(org, project, failedRunId)
            : undefined;
        parts.tests = {
          total,
          failed,
          failedTests: first
            ? [{ title: first.name, file: "", error: firstMessageLine(first.error) }]
            : [],
        };
      }
      const pct = await d.coverage(org, project, run.id);
      if (run.state === "succeeded" && pct !== undefined)
        parts.coverage = { percent: pct, covered: 0, total: 0 };
      if (run.state === "failed" && !(parts.tests?.failed ?? 0)) {
        const task = failedTaskOf(await d.timeline(org, project, run.id));
        if (task) {
          parts.failedStep = task.name;
          const error = task.issues?.find((i) => i.type === "error" && firstMessageLine(i.message));
          if (error) parts.failureCauses = [firstMessageLine(error.message)];
        }
      }
      return parts;
    } catch {
      return undefined;
    }
  }
}
