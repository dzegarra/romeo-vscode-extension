// Is a watched branch broken? From the runs of its pipelines: which are red, since when, which run
// broke them, and the texts of the alarm (status bar item, modal, area). Port of OLD
// baseBranchHealth for any watched branch (024 FR-001). The PR that broke it is named only when the
// run's commit is a squash commit of the form "Merged PR n: ..." (FR-003). Pure.
import { mergesBetween, type BranchMerge } from "./branchMerges";
import {
  formatDuration,
  hasFailedTests,
  isActive,
  runLabel,
  runState,
  shortBranchName,
  type BuildRun,
  type RunModel,
  type RunProgress,
  type RunState,
} from "../ci/pipelines";

/** A pipeline whose newest run on the branch is older than this no longer runs there: ignored. */
export const STALE_PIPELINE_DAYS = 14;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** The run that broke a pipeline: the first failure after its last green run. */
/** A run of a branch as the branch modules read it (the store maps an Azure DevOps build to it). */
export interface Run {
  id: number;
  pipeline: { id: number; name: string };
  /** Short name ("main") or "refs/heads/main": both are read */
  branch: string;
  /** What queued it: "pullRequest", "manual", "schedule", "individualCI", "batchedCI"... */
  reason: string;
  status: BuildRun["status"];
  result?: BuildRun["result"];
  queueTime: string;
  startTime?: string;
  finishTime?: string;
  requestedFor?: { id: string; displayName: string };
  /** Commit the run built: for a batched run of a branch, its head when it was queued */
  sourceVersion?: string;
  webUrl: string;
}

export const isRed = (state: RunState): boolean => state === "failed" || state === "partial";

export function toRunModel(run: Run): RunModel {
  return {
    id: run.id,
    pipeline: run.pipeline.name,
    definitionId: run.pipeline.id,
    state: runState(run),
    url: run.webUrl,
    startTime: run.startTime,
    finishTime: run.finishTime,
  };
}

export interface BreakingRun {
  runId: number;
  url: string;
  finishTime?: string;
  /** From its squash commit "Merged PR n: ..."; undefined for a direct push, a schedule, a manual run */
  pullRequestId?: number;
  /** The PR title after "Merged PR n: " */
  message?: string;
  /** Whoever queued the run (the one who completed the PR), not necessarily the author */
  requestedFor?: string;
  /** What queued it: "schedule", "manual", "individualCI"... */
  reason?: string;
}

/** A run of a broken pipeline that is queued or running: maybe the fix. */
export interface NewRun {
  runId: number;
  url: string;
  state: "queued" | "running";
  /** The failed jobs of the failing run are run again (same id): its start is the first attempt's */
  rerun: boolean;
  queueTime?: string;
  startTime?: string;
  requestedFor?: string;
  /** Median duration of the pipeline's last succeeded runs on the branch, in ms */
  usualMs?: number;
  /** The step it is at, from its timeline (filled by the store while it runs) */
  progress?: RunProgress;
}

export interface BrokenPipeline {
  definitionId: number;
  pipeline: string;
  /** Its last finished run that was not canceled: failed or partially succeeded */
  run: RunModel;
  brokenBy: BreakingRun;
  newRun?: NewRun;
}

export interface BranchHealth {
  branch: string;
  /** Sorted by pipeline name; empty: the branch is green (or has no run) */
  broken: BrokenPipeline[];
}

/**
 * The merge a run built: the one between the commit of the previous run of its pipeline and its own
 * (a batched run may build several: then none is named here, the area lists them); without a
 * previous run, the squash commit it built, when it is one.
 */
function mergeOfRun(
  run: Run,
  previous: Run | undefined,
  merges: readonly BranchMerge[],
): BranchMerge | undefined {
  if (!run.sourceVersion) return undefined;
  const between = previous?.sourceVersion
    ? mergesBetween(merges, previous.sourceVersion, run.sourceVersion)
    : undefined;
  if (between) return between.length === 1 ? between[0] : undefined;
  return merges.find((candidate) => candidate.commit === run.sourceVersion);
}

function breakingRun(
  run: Run,
  previous: Run | undefined,
  merges: readonly BranchMerge[],
): BreakingRun {
  const merge = mergeOfRun(run, previous, merges);
  return {
    runId: run.id,
    url: run.webUrl,
    finishTime: run.finishTime,
    pullRequestId: merge?.pullRequestId,
    message: merge?.title,
    requestedFor: run.requestedFor?.displayName,
    reason: run.reason,
  };
}

/** How many succeeded runs give the usual duration */
const USUAL_RUNS = 5;

/** Median duration of the last succeeded runs (newest first in `sorted`); undefined without one. */
export function usualDuration(
  sorted: readonly Run[],
  stateOf: (run: Run) => RunState,
): number | undefined {
  const durations = sorted
    .filter((run) => stateOf(run) === "succeeded" && run.startTime && run.finishTime)
    .slice(0, USUAL_RUNS)
    .map((run) => Date.parse(run.finishTime ?? "") - Date.parse(run.startTime ?? ""))
    .filter((ms) => ms > 0)
    .sort((a, b) => a - b);
  return durations.length ? durations[Math.floor((durations.length - 1) / 2)] : undefined;
}

/** The newest run that is queued or running after the latest finished one, or a re-run of that one. */
function newRunOf(
  sorted: readonly Run[],
  latest: Run,
  stateOf: (run: Run) => RunState,
): NewRun | undefined {
  const active = sorted.find(
    (run) => isActive(runState(run)) && (run.id === latest.id || run.queueTime > latest.queueTime),
  );
  if (!active) return undefined;
  return {
    runId: active.id,
    url: active.webUrl,
    state: runState(active) === "queued" ? "queued" : "running",
    rerun: active.id === latest.id,
    queueTime: active.queueTime,
    startTime: active.startTime,
    requestedFor: active.requestedFor?.displayName,
    usualMs: usualDuration(sorted, stateOf),
  };
}

/**
 * The state of a run, where a run that is running again (a re-run of its failed jobs keeps its id)
 * keeps the finished state it had at the previous fetch: a re-run neither clears the alarm nor
 * moves its culprit.
 */
export function stateWith(previous: ReadonlyMap<number, RunState>): (run: Run) => RunState {
  return (run) => {
    const state = runState(run);
    return isActive(state) ? (previous.get(run.id) ?? state) : state;
  };
}

/** The pipeline is broken when its last finished, not canceled run is red; undefined otherwise. */
function brokenPipeline(
  runs: readonly Run[],
  previous: ReadonlyMap<number, RunState>,
  merges: readonly BranchMerge[],
  now: Date,
): BrokenPipeline | undefined {
  const stateOf = stateWith(previous);
  const sorted = [...runs].sort((a, b) => b.queueTime.localeCompare(a.queueTime));
  const newest = sorted.at(0);
  const newestTime = Date.parse(newest?.finishTime ?? newest?.queueTime ?? "");
  if (!newest || !(now.getTime() - newestTime < STALE_PIPELINE_DAYS * MS_PER_DAY)) return undefined;
  // Running runs do not clear the alarm (re-runs keep their last state), canceled ones are skipped
  const finished = sorted.filter((run) => {
    const state = stateOf(run);
    return !isActive(state) && state !== "canceled";
  });
  const latest = finished.at(0);
  if (!latest || !isRed(stateOf(latest))) return undefined;
  // The first failure of the red streak broke it (the oldest known when no green run is in reach).
  // Only a success of this same pipeline ends the streak: `runs` are the runs of one pipeline.
  const green = finished.findIndex((run) => stateOf(run) === "succeeded");
  const streak = green === -1 ? finished : finished.slice(0, green);
  const breaker = streak.at(-1) ?? latest;
  return {
    definitionId: latest.pipeline.id,
    pipeline: latest.pipeline.name,
    run: { ...toRunModel(latest), state: stateOf(latest) },
    brokenBy: breakingRun(
      breaker,
      sorted.slice(sorted.indexOf(breaker) + 1).find((older) => older.sourceVersion),
      merges,
    ),
    newRun: newRunOf(sorted, latest, stateOf),
  };
}

/** The finished state of each run, kept for the runs running again (re-runs), for the next fetch. */
export function finishedStates(
  runs: readonly Run[],
  previous: ReadonlyMap<number, RunState>,
): Map<number, RunState> {
  const stateOf = stateWith(previous);
  return new Map(
    runs.flatMap((run) => {
      const state = stateOf(run);
      return isActive(state) ? [] : [[run.id, state] as const];
    }),
  );
}

const ignoredSet = (names: readonly string[]) => new Set(names.map((n) => n.trim().toLowerCase()));

/** The runs of the branch, of the pipelines not ignored. */
export function pipelineRuns(
  runs: readonly Run[],
  branch: string,
  ignoredPipelines: readonly string[],
): Run[] {
  const ignored = ignoredSet(ignoredPipelines);
  return runs.filter(
    (run) =>
      shortBranchName(run.branch) === branch && !ignored.has(run.pipeline.name.toLowerCase()),
  );
}

/**
 * The pipelines broken on the branch, from its recent runs (any reason). `previous`: the finished
 * states of the previous fetch (finishedStates), for the re-runs. `merges`: the merges of the
 * branch, newest first, to name the PR that broke it.
 */
export function branchHealth(
  runs: readonly Run[],
  branch: string,
  ignoredPipelines: readonly string[],
  now: Date,
  previous: ReadonlyMap<number, RunState> = new Map(),
  merges: readonly BranchMerge[] = [],
): BranchHealth {
  const byPipeline = new Map<number, Run[]>();
  for (const run of pipelineRuns(runs, branch, ignoredPipelines)) {
    byPipeline.set(run.pipeline.id, [...(byPipeline.get(run.pipeline.id) ?? []), run]);
  }
  const broken = [...byPipeline.values()]
    .map((pipelineRunsList) => brokenPipeline(pipelineRunsList, previous, merges, now))
    .filter((pipeline): pipeline is BrokenPipeline => !!pipeline)
    .sort((a, b) => a.pipeline.localeCompare(b.pipeline));
  return { branch, broken };
}

/** A finished run of a pipeline on the branch, for the history strip of the timeline. */
export interface FinishedBranchRun {
  runId: number;
  definitionId: number;
  pipeline: string;
  red: boolean;
  finishTime: string;
  /** The commit the run built: the merges between two runs are the ones that broke it */
  sourceVersion?: string;
}

/** The finished, not canceled runs on the branch (the pipelines not ignored), oldest first. */
export function finishedBranchRuns(
  runs: readonly Run[],
  branch: string,
  ignoredPipelines: readonly string[],
  previous: ReadonlyMap<number, RunState> = new Map(),
): FinishedBranchRun[] {
  const stateOf = stateWith(previous);
  return pipelineRuns(runs, branch, ignoredPipelines)
    .flatMap((run): FinishedBranchRun[] => {
      const state = stateOf(run);
      if (isActive(state) || state === "canceled" || !run.finishTime) return [];
      return [
        {
          runId: run.id,
          definitionId: run.pipeline.id,
          pipeline: run.pipeline.name,
          red: isRed(state),
          finishTime: run.finishTime,
          sourceVersion: run.sourceVersion,
        },
      ];
    })
    .sort((a, b) => a.finishTime.localeCompare(b.finishTime));
}

/** One incident per pipeline and breaking run: a later failure of the same red streak is the same. */
export function incidentKey(
  pipeline: Pick<BrokenPipeline, "brokenBy" | "definitionId">,
  branch = "",
): string {
  return `${branch}:${pipeline.definitionId}:${pipeline.brokenBy.runId}`;
}

/** The broken pipelines the user was not told about yet (the modal is shown once per incident). */
export function newIncidents(health: BranchHealth, notified: Iterable<string>): BrokenPipeline[] {
  const known = new Set(notified);
  return health.broken.filter((pipeline) => !known.has(incidentKey(pipeline, health.branch)));
}

/** How many incident keys are kept: enough for every pipeline of a few weeks of red. */
const MAX_NOTIFIED = 50;

/** The notified keys plus the new ones, the newest last, trimmed. */
export function rememberIncidents(
  notified: readonly string[],
  incidents: readonly BrokenPipeline[],
  branch: string,
): string[] {
  const keys = incidents.map((pipeline) => incidentKey(pipeline, branch));
  return [...notified.filter((key) => !keys.includes(key)), ...keys].slice(-MAX_NOTIFIED);
}

/** When the branch broke: the earliest breaking run; undefined when not known. */
export function brokenSince(health: BranchHealth): string | undefined {
  return health.broken
    .map((pipeline) => pipeline.brokenBy.finishTime)
    .filter((time): time is string => !!time)
    .sort()
    .at(0);
}

/** The PR when one merge broke every pipeline. */
export function singleCulprit(health: BranchHealth): number | undefined {
  const ids = new Set(health.broken.map((pipeline) => pipeline.brokenBy.pullRequestId));
  const [only] = ids;
  return ids.size === 1 ? only : undefined;
}

/** "$(flame) main broken · PR 13837 · 12m", spinning while a new run is going. */
export function branchStatusText(health: BranchHealth, now: Date): string {
  const since = brokenSince(health);
  const culprit = singleCulprit(health);
  return [
    `$(flame) ${health.branch} broken`,
    culprit === undefined ? undefined : `PR ${culprit}`,
    since ? formatDuration(now.getTime() - Date.parse(since)) : undefined,
    health.broken.some((pipeline) => pipeline.newRun) ? "$(sync~spin)" : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** "PR 13837: Fix the login (completed by Ana)", "Push: Bump version", "Run 4567". */
export function breakingRunText(brokenBy: BreakingRun): string {
  const by = brokenBy.requestedFor ? ` (completed by ${brokenBy.requestedFor})` : "";
  if (brokenBy.pullRequestId !== undefined) {
    return `PR ${brokenBy.pullRequestId}${brokenBy.message ? `: ${brokenBy.message}` : ""}${by}`;
  }
  return brokenBy.message ? `Push: ${brokenBy.message}` : `Run ${brokenBy.runId}`;
}

/** "Run tests · step 20 of 43", "Waiting for an agent"; undefined while the step is not known. */
export function progressText(progress: RunProgress | undefined): string | undefined {
  if (!progress) return undefined;
  if (progress.waiting) return "Waiting for an agent";
  const stage = progress.stage ? `${progress.stage} › ` : "";
  return `${stage}${progress.step} · step ${progress.index} of ${progress.total}`;
}

function newRunPhrase(run: NewRun): string {
  const what = run.rerun ? "failed jobs re-running" : `new run ${run.runId} ${run.state}`;
  const step = progressText(run.progress);
  return step ? `${what}, ${step.charAt(0).toLowerCase()}${step.slice(1)}` : what;
}

/** "Linting failed" / "UI: 3 tests failed · new run 73866 running, at Run tests · step 20 of 43". */
export function brokenPipelineText(pipeline: BrokenPipeline, now: Date): string {
  const label = runLabel(pipeline.run, now).text;
  return `${pipeline.pipeline}: ${label}${pipeline.newRun ? ` · ${newRunPhrase(pipeline.newRun)}` : ""}`;
}

/** "3 tests failed in a.spec.ts": what failed, with the test files when known. */
export function failureWithFiles(pipeline: BrokenPipeline, now: Date): string {
  const label = runLabel(pipeline.run, now).text;
  const files = [
    ...new Set((pipeline.run.tests?.failedTests ?? []).map((test) => test.file).filter(Boolean)),
  ];
  return hasFailedTests(pipeline.run) && files.length
    ? `${label} in ${files.slice(0, 2).join(", ")}`
    : label;
}

/** "scheduled", "manual", "push"... for "First failed run: scheduled". */
export function reasonWord(reason: string | undefined): string {
  const words: Record<string, string> = {
    schedule: "scheduled",
    manual: "manual",
    individualCI: "push",
    batchedCI: "push",
  };
  return (reason && words[reason]) || "run";
}

/** When a new run should end, from the usual duration; undefined while queued, for a re-run or without history. */
export function runTiming(
  run: Pick<NewRun, "rerun" | "startTime" | "usualMs"> & { state: string },
  now: Date,
): { usualMs: number; end: string; late: boolean; percent: number } | undefined {
  if (run.state !== "running" || run.rerun || !run.startTime || !run.usualMs) return undefined;
  const start = Date.parse(run.startTime);
  const elapsed = now.getTime() - start;
  return {
    usualMs: run.usualMs,
    end: new Date(start + run.usualMs).toISOString(),
    late: elapsed > run.usualMs,
    percent: Math.min(100, Math.max(0, Math.round((elapsed / run.usualMs) * 100))),
  };
}
