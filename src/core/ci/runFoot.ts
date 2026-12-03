/**
 * The last row of a PR card (design component PullRequestCard): its CI run going (Rule PRCARD-8), the tests and the
 * coverage of its last run when it passed (Rule PRCARD-7), or what made it fail (Rule PRCARD-9). Pure, so no "vscode"
 * import
 */
import { coverageLevel, type CoverageLevel, type CoverageThresholds } from "../cards/coverage";
import { formatDuration, runTiming, type RunModel } from "./pipelines";
import { worstRunState } from "./worstRun";

/** The run going on a card (PRCARD-8). */
export interface CardCiRun {
  state: "queued" | "running";
  runId: number;
  /** Share of the usual duration used, 0 to 100; absent without a usual duration. */
  pct?: number;
  late: boolean;
  text: string;
  tip: string;
}

/** What made the failed run fail (PRCARD-9). */
export interface CardCiFailure {
  runId: number;
  text: string;
  /** Other causes besides the one shown. */
  more: number;
  tip: string;
}

/** The CI part of the last row of a card. */
export interface RunFoot {
  ci?: CardCiRun;
  tests?: { count: number; tip: string };
  coverage?: { percent: number; delta?: number; level: CoverageLevel; tip: string };
  failure?: CardCiFailure;
}

export interface RunFootContext {
  now?: number;
  /** The coverage thresholds of the settings: the colour of the percent */
  coverage?: CoverageThresholds;
}

/** "16:32", local time */
function clock(iso: string): string {
  const date = new Date(iso);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/** "Run tests · 20/43"; "waiting for an agent" while the job has none; undefined without a step */
function shortStep(run: RunModel): string | undefined {
  const progress = run.progress;
  if (!progress) {
    return undefined;
  }
  return progress.waiting
    ? "waiting for an agent"
    : `${progress.step} · ${String(progress.index)}/${String(progress.total)}`;
}

/** "At Lint › Run lint · step 6 of 43" */
function longStep(run: RunModel): string | undefined {
  const progress = run.progress;
  if (!progress || progress.waiting) {
    return undefined;
  }
  const stage = progress.stage ? `${progress.stage} › ` : "";
  return `At ${stage}${progress.step} · step ${String(progress.index)} of ${String(progress.total)}`;
}

// Rule PRCARD-8
/** A run going: queued, or running with the share of the usual duration used, the step and the time left */
export function cardCiRun(run: RunModel, now: number): CardCiRun {
  const head = `CI ${run.state === "queued" ? "queued" : "running"} · run ${String(run.id)}`;
  if (run.state !== "running") {
    return { state: "queued", runId: run.id, late: false, text: "waiting for an agent", tip: head };
  }
  const timing = runTiming(
    { state: "running", rerun: false, startTime: run.startTime, usualMs: run.usualMs },
    new Date(now),
  );
  const elapsed = run.startTime ? now - Date.parse(run.startTime) : undefined;
  let when = elapsed === undefined ? "running" : `running ${formatDuration(elapsed)}`;
  if (timing) {
    when = timing.late
      ? `longer than usual (~${formatDuration(timing.usualMs).replace(/ /g, "\u00a0")})`
      : `≈ ${formatDuration(timing.usualMs - (elapsed ?? 0))} left`;
  }
  const ends = timing && !timing.late ? `ends ≈ ${clock(timing.end)}` : undefined;
  return {
    state: "running",
    runId: run.id,
    pct: timing && (timing.late ? 100 : timing.percent),
    late: timing?.late ?? false,
    text: [shortStep(run), when].filter(Boolean).join(" · "),
    tip: [head, longStep(run), ends].filter(Boolean).join(" · "),
  };
}

/** The run going that says most: a running one before a queued one */
function goingRun(runs: readonly RunModel[]): RunModel | undefined {
  return runs.find((run) => run.state === "running") ?? runs.find((run) => run.state === "queued");
}

// Rule PRCARD-7
/** Tests and coverage of the last runs when they all passed: the tests of every pipeline, the first coverage */
function passedFoot(runs: readonly RunModel[], thresholds: CoverageThresholds): RunFoot {
  const green = runs.filter((run) => run.state === "succeeded");
  const tested = green.filter((run) => run.tests && run.tests.total > 0);
  const count = tested.reduce((sum, run) => sum + (run.tests?.total ?? 0), 0);
  const covered = green.find((run) => run.coverage);
  const coverage = covered?.coverage;
  const where =
    tested.length === 1 ? `in run ${String(tested[0]?.id)}` : `in ${String(tested.length)} runs`;
  const change =
    coverage?.delta === undefined
      ? ""
      : ` · ${coverage.delta >= 0 ? "+" : ""}${coverage.delta.toFixed(1)} points since the previous run of this PR`;
  return {
    tests: count > 0 ? { count, tip: `${String(count)} tests passed ${where}` } : undefined,
    coverage:
      covered && coverage
        ? {
            percent: coverage.percent,
            delta: coverage.delta,
            level: coverageLevel(coverage.percent, thresholds),
            tip: `Lines covered by run ${String(covered.id)} of ${covered.pipeline}: ${coverage.covered.toLocaleString(
              "en-US",
            )} of ${coverage.total.toLocaleString("en-US")}${change}`,
          }
        : undefined,
  };
}

// Rule PRCARD-9
/** What made a run fail: its failed tests, else the causes read from the log of its failed step; none known: none */
export function cardCiFailure(run: RunModel): CardCiFailure | undefined {
  const tests = run.tests;
  const failedTests = tests && tests.failed > 0 ? tests.failedTests : [];
  const causes = failedTests.length
    ? failedTests.map((test) => `${test.title} failed${test.error ? ` · ${test.error}` : ""}`)
    : (run.failureCauses ?? []);
  const [first] = causes;
  if (!causes.length) {
    return undefined;
  }
  const total = failedTests.length ? Math.max(tests?.failed ?? 0, causes.length) : causes.length;
  const where = run.failedStep && !failedTests.length ? ` at ${run.failedStep}` : "";
  const more = total - causes.length;
  return {
    runId: run.id,
    text: failedTests.length ? `${failedTests[0]?.title ?? ""} failed` : (first ?? ""),
    more: total - 1,
    tip: [
      `${run.pipeline} · run ${String(run.id)} failed${where}`,
      ...causes.map((cause) => `• ${cause}`),
      ...(more > 0 ? [`… and ${String(more)} more`] : []),
      "Click to open the run",
    ].join("\n"),
  };
}

/**
 * The CI part of the last row of a PR card: the run going, else the tests and coverage when every last run passed,
 * else what made the failed run fail (the run the status line names). A canceled or missing run: nothing
 */
export function prRunFoot(runs: readonly RunModel[], ctx: RunFootContext): RunFoot {
  const going = goingRun(runs);
  if (going) {
    return { ci: cardCiRun(going, ctx.now ?? Date.now()) };
  }
  const worst = worstRunState([...runs]);
  if (worst === "succeeded") {
    return passedFoot(runs, ctx.coverage ?? {});
  }
  // The same run as the status line of the card (ciStatus: the first run of the worst state)
  const failed =
    worst === "failed" || worst === "partial" ? runs.find((run) => run.state === worst) : undefined;
  const failure = failed && cardCiFailure(failed);
  return failure ? { failure } : {};
}
