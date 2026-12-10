import { diskKey, type DiskCache } from "../azdo/diskCache";
import type { CiBuild } from "../azdo/endpoints/builds";
import {
  branchHealth,
  finishedStates,
  toRunModel,
  type BranchHealth,
  type Run,
} from "../core/branches/branchHealth";
import {
  mergesOfCommits,
  type BranchCommit,
  type BranchMerge,
} from "../core/branches/branchMerges";
import { HISTORY_RUNS } from "../core/branches/branchStatus";
import type { WatchedBranch } from "../core/branches/watched";
import {
  ActiveRunsLoader,
  type ActiveRunsSource,
  type ProgressRecord,
} from "../core/ci/activeRuns";
import { isActive, runState, type RunProgress, type RunState } from "../core/ci/pipelines";
import { Emitter } from "../core/emitter";
import type { DataLayer } from "./data/dataLayer";
import { HeldMap, StoreLayer } from "./data/held";
import type {
  FetchedAnswer,
  SharedAnswer,
  SharedFetchRequest,
} from "../core/freshness/sharedFetch";

// The runs of the watched branches (024 FR-007..FR-009). Per repository x branch: one runs read a
// minute through the shared fetch (so windows share it), one timeline read a minute per run going,
// one commits read per finished run not seen before (its merges, kept on disk by run id). A failed
// read leaves the branch unknown; an empty answer is a branch without an area. No read at all while
// nothing wants the data (the alert, the areas and the lanes are all off).

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** The runs read go back this far (plan "Branch runs"). */
export const RUNS_WINDOW_DAYS = 14;
export const RUNS_TOP = 100;
export const RUNS_INTERVAL_MS = MINUTE_MS;

/** Who wants the data: the store reads while at least one is on. */
export type Interest = "alert" | "areas" | "lanes";

export interface BranchRunsDeps {
  /** The shared fetch of 006: one read per interval for all the windows of a project. */
  fetch: { run<T>(req: SharedFetchRequest<T>): Promise<SharedAnswer<T>> };
  /** API-BLD-9; `ref` is "refs/heads/<branch>". */
  builds: (
    org: string,
    project: string,
    repositoryId: string,
    ref: string,
    minTime: string,
    top: number,
  ) => Promise<CiBuild[]>;
  /** API-BLD-5 */
  timeline: (org: string, project: string, buildId: number) => Promise<readonly ProgressRecord[]>;
  /** API-GIT-9, a short branch name, both dates inclusive. */
  commits: (
    org: string,
    project: string,
    repositoryId: string,
    branch: string,
    from: string,
    to: string,
  ) => Promise<readonly BranchCommit[]>;
  /** Finished runs and their merges are final: kept on disk by run id. */
  disk?: Pick<DiskCache, "readThrough">;
  /** The data layer of an organization (036/FR-012); absent: the store holds its own (tests). */
  layer?: (org: string) => DataLayer;
  loader?: ActiveRunsLoader;
  now?: () => number;
}

export interface BranchRunsInput {
  connection: { org: string; project: string } | undefined;
  /** From `watchedBranchesOf`, over every watched repository. */
  branches: readonly WatchedBranch[];
  /** `ci.baseBranchIgnoredPipelines` */
  ignoredPipelines: readonly string[];
  /** Refresh: read whatever the age of the shared record. */
  force?: boolean;
}

/** What is known of one watched branch. `unknown`: not read yet or the read failed (no area, no lane, no badge). */
export interface BranchSnapshot {
  repository: { id: string; name: string };
  branch: string;
  isBase: boolean;
  status: "known" | "unknown";
  /** Newest first; empty with `known`: no run (an area with only "No runs yet", no lane, no badge). */
  runs: Run[];
  health: BranchHealth;
  /** The merges of the runs read, newest first. */
  merges: BranchMerge[];
  /** Step of each run going, by run id. */
  progress: ReadonlyMap<number, RunProgress>;
  /** Finished state of each run, for the re-runs of the next fetch. */
  known: ReadonlyMap<number, RunState>;
  asOf?: string;
}

const unknownSnapshot = (b: WatchedBranch): BranchSnapshot => ({
  repository: b.repository,
  branch: b.branch,
  isBase: b.isBase,
  status: "unknown",
  runs: [],
  health: { branch: b.branch, broken: [] },
  merges: [],
  progress: new Map(),
  known: new Map(),
});

const isBuildList = (answer: unknown): answer is CiBuild[] => Array.isArray(answer);

/** The branch run of a build; undefined for one without a pipeline or a queue time. */
export function toRun(build: CiBuild): Run | undefined {
  if (!build.definition || !build.queueTime) return undefined;
  const who = build.requestedFor;
  const id = who?.id ?? who?.uniqueName ?? who?.displayName;
  return {
    id: build.id,
    pipeline: { id: build.definition.id, name: build.definition.name },
    branch: build.sourceBranch ?? "",
    reason: build.reason ?? "",
    status: (build.status ?? "completed") as Run["status"],
    result: build.result as Run["result"],
    queueTime: build.queueTime,
    startTime: build.startTime,
    finishTime: build.finishTime,
    ...(who && id ? { requestedFor: { id, displayName: who.displayName ?? id } } : {}),
    sourceVersion: build.sourceVersion,
    webUrl: build._links?.web?.href ?? "",
  };
}

const keyOf = (b: WatchedBranch) => `${b.repository.id.toLowerCase()}|${b.branch}`;

export class BranchRunsStore {
  private readonly interests = new Set<Interest>();
  private readonly snapshotsByKey: HeldMap<BranchSnapshot>;
  private order: string[] = [];
  private readonly mergesByRun: HeldMap<BranchMerge[]>;
  private readonly layer: StoreLayer;
  private readonly changed = new Emitter<readonly BranchSnapshot[]>();
  readonly onDidChange = this.changed.event;
  private readonly loader: ActiveRunsLoader;
  private inFlight: Promise<void> | undefined;

  constructor(private readonly deps: BranchRunsDeps) {
    this.layer = new StoreLayer(deps.layer);
    this.snapshotsByKey = new HeldMap<BranchSnapshot>(this.layer.current, "builds", "branch");
    this.mergesByRun = new HeldMap<BranchMerge[]>(this.layer.current, "builds", "merges");
    this.loader = deps.loader ?? new ActiveRunsLoader();
  }

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  /** The views and the alert switch what they need on or off; `update` reads only while one is on. */
  setInterest(who: Interest, on: boolean): void {
    if (on) this.interests.add(who);
    else this.interests.delete(who);
  }

  get interested(): boolean {
    return this.interests.size > 0;
  }

  /** One per watched branch of the last update, in its order. */
  get snapshots(): readonly BranchSnapshot[] {
    return this.order.flatMap((k) => this.snapshotsByKey.get(k) ?? []);
  }

  snapshot(repositoryId: string, branch: string): BranchSnapshot | undefined {
    return this.snapshotsByKey.get(`${repositoryId.toLowerCase()}|${branch}`);
  }

  /** Forgets what was read (a new connection). */
  clear(): void {
    this.snapshotsByKey.clear();
    this.order = [];
    this.mergesByRun.clear();
  }

  /**
   * One cycle: reads what is due (the shared record of a minute answers the rest), then emits the
   * snapshots. Safe to call often. No read while nobody is interested.
   */
  update(input: BranchRunsInput): Promise<void> {
    // A cycle at a time: a call during one waits for it, then looks again
    const run = (this.inFlight ?? Promise.resolve()).then(() => this.cycle(input));
    const settled = run.finally(() => {
      if (this.inFlight === settled) this.inFlight = undefined;
    });
    this.inFlight = settled;
    return settled;
  }

  private async cycle(input: BranchRunsInput): Promise<void> {
    const { connection } = input;
    if (!connection) {
      if (this.snapshotsByKey.size) {
        this.clear();
        this.changed.fire([]);
      }
      return;
    }
    if (!this.interested) return;
    this.layer.use(connection.org);
    this.order = input.branches.map(keyOf);
    const wanted = new Set(this.order);
    for (const key of this.snapshotsByKey.keys())
      if (!wanted.has(key)) this.snapshotsByKey.delete(key);
    await Promise.all(
      input.branches.map(async (branch) => {
        this.snapshotsByKey.set(
          keyOf(branch),
          await this.readBranch(connection, branch, input).catch(() => unknownSnapshot(branch)),
        );
      }),
    );
    this.changed.fire(this.snapshots);
  }

  private async readBranch(
    { org, project }: { org: string; project: string },
    branch: WatchedBranch,
    input: BranchRunsInput,
  ): Promise<BranchSnapshot> {
    const now = this.now();
    const minTime = new Date(now - RUNS_WINDOW_DAYS * DAY_MS).toISOString();
    const ref = `refs/heads/${branch.branch}`;
    const fetched = await this.deps.fetch.run<CiBuild[]>({
      org,
      project,
      kind: `branchRuns:${branch.repository.id.toLowerCase()}:${branch.branch}`,
      intervalMs: RUNS_INTERVAL_MS,
      ...(input.force ? { force: true } : {}),
      valid: isBuildList,
      fetch: async (): Promise<FetchedAnswer<CiBuild[]>> => ({
        answer: await this.deps.builds(org, project, branch.repository.id, ref, minTime, RUNS_TOP),
        asOf: new Date(this.now()).toISOString(),
      }),
    });
    const runs = fetched.answer
      .flatMap((b) => toRun(b) ?? [])
      .sort((a, b) => b.queueTime.localeCompare(a.queueTime));
    const before = this.snapshotsByKey.get(keyOf(branch));
    const known = before?.known ?? new Map<number, RunState>();
    const ignored = input.ignoredPipelines;

    // The merges of the runs the areas show, and of the runs that broke a pipeline
    const first = branchHealth(runs, branch.branch, ignored, new Date(now), known);
    const breakers = new Set(first.broken.map((p) => p.brokenBy.runId));
    const merges = await this.mergesOf({ org, project }, branch, runs, breakers);
    const health = branchHealth(runs, branch.branch, ignored, new Date(now), known, merges);

    const progress = await this.progressOf({ org, project }, runs, now);
    for (const pipeline of health.broken) {
      const step = pipeline.newRun && progress.get(pipeline.newRun.runId);
      if (pipeline.newRun && step) pipeline.newRun.progress = step;
    }
    return {
      repository: branch.repository,
      branch: branch.branch,
      isBase: branch.isBase,
      status: "known",
      runs,
      health,
      merges,
      progress,
      known: finishedStates(runs, known),
      ...(fetched.asOf !== undefined ? { asOf: fetched.asOf } : {}),
    };
  }

  /** Step of every run going: one timeline read a minute per run at most (ActiveRunsLoader). */
  private async progressOf(
    { org, project }: { org: string; project: string },
    runs: readonly Run[],
    now: number,
  ): Promise<Map<number, RunProgress>> {
    const going = runs.filter((r) => runState(r) === "running");
    if (!going.length) return new Map();
    const source: ActiveRunsSource = {
      getBuildTimeline: (id) => this.deps.timeline(org, project, id),
      // The usual duration comes from the runs of the branch (branchHealth), not from a read
      getSucceededPullRequestBuilds: () => Promise.resolve([]),
    };
    const enriched = await this.loader.enrich(source, going.map(toRunModel), true, now);
    return new Map(enriched.flatMap((r) => (r.progress ? [[r.id, r.progress] as const] : [])));
  }

  /**
   * The merges of the newest finished runs and of the breaking runs: for each, the squash commits
   * between the queue time of the previous run of its pipeline and its own, read once and kept by run id.
   */
  private async mergesOf(
    { org, project }: { org: string; project: string },
    branch: WatchedBranch,
    runs: readonly Run[],
    breakers: ReadonlySet<number>,
  ): Promise<BranchMerge[]> {
    const finished = runs.filter((r) => !isActive(runState(r)) && r.sourceVersion);
    const wanted = new Set(finished.slice(0, HISTORY_RUNS).map((r) => r.id));
    for (const id of breakers) wanted.add(id);
    const all = new Map<string, BranchMerge>();
    await Promise.all(
      finished
        .filter((r) => wanted.has(r.id))
        .map(async (run) => {
          const previous = runs.find(
            (other) => other.pipeline.id === run.pipeline.id && other.queueTime < run.queueTime,
          );
          const from =
            previous?.queueTime ?? new Date(Date.parse(run.queueTime) - DAY_MS).toISOString();
          try {
            const found = await this.mergesOfRun(
              { org, project },
              branch,
              run.id,
              from,
              run.queueTime,
            );
            for (const merge of found) all.set(merge.commit, merge);
          } catch {
            // This run names no merge until the next cycle reads them again
          }
        }),
    );
    return [...all.values()].sort((a, b) => b.at.localeCompare(a.at));
  }

  private async mergesOfRun(
    { org, project }: { org: string; project: string },
    branch: WatchedBranch,
    runId: number,
    from: string,
    to: string,
  ): Promise<BranchMerge[]> {
    const memory = `${branch.repository.id}|${String(runId)}`;
    const held = this.mergesByRun.get(memory);
    if (held) return held;
    const read = async () =>
      mergesOfCommits(
        await this.deps.commits(org, project, branch.repository.id, branch.branch, from, to),
      );
    const merges = this.deps.disk
      ? await this.deps.disk.readThrough<BranchMerge[]>({
          key: diskKey(org, project, "branchMerges", `${branch.repository.id}:${String(runId)}`),
          accept: () => true,
          read,
          keep: () => ({}),
        })
      : await read();
    this.mergesByRun.set(memory, merges);
    return merges;
  }
}
