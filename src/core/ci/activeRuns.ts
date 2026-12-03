/**
 * What a PR card shows of a run going (Rule PRCARD-8): the usual duration of its pipeline and, for the user's PRs and
 * the PRs to review, the step it is at. No "vscode" import
 */
import type { BuildRun, RunModel, RunProgress } from "./pipelines";
import { runState, usualDuration } from "./pipelines";

/** A record of a build timeline, what `runProgress` reads (API-BLD-5; `TimelineRecord` fits) */
export interface ProgressRecord {
  id?: string;
  parentId?: string | null;
  /** Timeline record kind (stage, phase, job, checkpoint…): any case */
  type: string;
  name: string;
  order?: number | null;
  state?: string;
  startTime?: string;
}

const DEFAULT_STAGE = "__default";

/** The task a running build is at (the first started when jobs run in parallel); undefined when nothing runs */
export function runProgress(records: readonly ProgressRecord[]): RunProgress | undefined {
  const is = (record: ProgressRecord, type: string) => record.type.toLowerCase() === type;
  const byId = new Map(
    records.flatMap((record) => (record.id ? [[record.id, record] as const] : [])),
  );
  const task = records
    .filter((record) => is(record, "task") && record.state === "inProgress")
    .sort((a, b) => (a.startTime ?? "").localeCompare(b.startTime ?? ""))
    .at(0);
  if (!task) {
    const waits = records.some((record) => is(record, "job") && record.state !== "completed");
    return waits ? { step: "", index: 0, total: 0, waiting: true } : undefined;
  }
  const siblings = records.filter(
    (record) => is(record, "task") && record.parentId === task.parentId,
  );
  const index = siblings.filter((record) => (record.order ?? 0) < (task.order ?? 0)).length + 1;
  let parent = task.parentId ? byId.get(task.parentId) : undefined;
  while (parent && !is(parent, "stage")) {
    parent = parent.parentId ? byId.get(parent.parentId) : undefined;
  }
  const stage = parent && parent.name !== DEFAULT_STAGE ? parent.name : undefined;
  return { step: task.name, stage, index, total: siblings.length, waiting: false };
}

/** What the loader reads: the endpoints' functions bound to the connection (API-BLD-5, API-BLD-11) */
export interface ActiveRunsSource {
  getBuildTimeline: (buildId: number) => Promise<readonly ProgressRecord[]>;
  getSucceededPullRequestBuilds: (definitionId: number, top: number) => Promise<BuildRun[]>;
}

const MS_PER_MINUTE = 60 * 1000;
/** The usual duration of a pipeline is read again after this long */
export const USUAL_TTL_MS = 60 * MS_PER_MINUTE;
/** The step of a run is read at most this often, however fast the runs are polled */
export const STEP_TTL_MS = MS_PER_MINUTE;
/** Green PR runs read; usualDuration takes the median of the first five */
const USUAL_RUNS = 5;

interface Kept<T> {
  at: number;
  value: T;
}

/** Keeps the usual durations by pipeline and the steps by run; a failed read leaves the value out until next time */
export class ActiveRunsLoader {
  private readonly usual = new Map<number, Kept<number | undefined>>();
  private readonly steps = new Map<number, Kept<RunProgress | undefined>>();
  private readonly pending = new Map<string, Promise<unknown>>();

  /**
   * The runs with, when running, the usual duration of their pipeline (one request per pipeline an hour) and, with
   * `withStep`, their step (one timeline request per run a minute at most). Finished and queued runs are unchanged
   */
  async enrich(
    source: ActiveRunsSource,
    runs: RunModel[],
    withStep: boolean,
    now = Date.now(),
  ): Promise<RunModel[]> {
    this.forgetFinished(runs);
    return Promise.all(
      runs.map(async (run) => {
        if (run.state !== "running") {
          return run;
        }
        const [usualMs, progress] = await Promise.all([
          run.definitionId === undefined ? undefined : this.usualOf(source, run.definitionId, now),
          withStep ? this.stepOf(source, run.id, now) : undefined,
        ]);
        return { ...run, usualMs: usualMs ?? run.usualMs, progress: progress ?? run.progress };
      }),
    );
  }

  private forgetFinished(runs: readonly RunModel[]): void {
    for (const run of runs) {
      if (run.state !== "running") {
        this.steps.delete(run.id);
      }
    }
  }

  private usualOf(
    source: ActiveRunsSource,
    definitionId: number,
    now: number,
  ): Promise<number | undefined> {
    return this.cached(
      this.usual,
      definitionId,
      now,
      USUAL_TTL_MS,
      `usual:${String(definitionId)}`,
      async () =>
        usualDuration(
          await source.getSucceededPullRequestBuilds(definitionId, USUAL_RUNS),
          runState,
        ),
    );
  }

  private stepOf(
    source: ActiveRunsSource,
    buildId: number,
    now: number,
  ): Promise<RunProgress | undefined> {
    return this.cached(this.steps, buildId, now, STEP_TTL_MS, `step:${String(buildId)}`, async () =>
      runProgress(await source.getBuildTimeline(buildId)),
    );
  }

  private async cached<T>(
    cache: Map<number, Kept<T | undefined>>,
    key: number,
    now: number,
    ttl: number,
    pendingKey: string,
    read: () => Promise<T | undefined>,
  ): Promise<T | undefined> {
    const kept = cache.get(key);
    if (kept && now - kept.at < ttl) {
      return kept.value;
    }
    const running = this.pending.get(pendingKey) as Promise<T | undefined> | undefined;
    if (running) {
      return running;
    }
    const promise = read()
      .then((value) => {
        cache.set(key, { at: now, value });
        return value;
      })
      // The last value known is kept until a read succeeds
      .catch(() => kept?.value)
      .finally(() => this.pending.delete(pendingKey));
    this.pending.set(pendingKey, promise);
    return promise;
  }
}

export const activeRunsLoader = new ActiveRunsLoader();
