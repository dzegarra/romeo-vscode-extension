import type { CiBuild } from "../azdo/endpoints/builds";
import {
  ActiveRunsLoader,
  type ActiveRunsSource,
  type ProgressRecord,
} from "../core/ci/activeRuns";
import {
  latestBranchRuns,
  mergeRuns,
  toRunModel,
  type BranchRun,
  type BuildRun,
  type MergeRun,
  type RunModel,
} from "../core/ci/pipelines";
import {
  PullRequestRunsSync,
  RECENT_RUNS_TOP,
  type PullRequestRunsSource,
} from "../core/ci/pullRequestRunsSync";
import {
  RunsPoller,
  RunsTracker,
  SIDE_READS_ACTIVE_MS,
  SIDE_READS_IDLE_MS,
  type FinishedRun,
  type FollowedPullRequest,
} from "../core/ci/runsPolling";
import { Emitter } from "../core/emitter";
import type { DataLayer } from "./data/dataLayer";
import { HeldCell, StoreLayer } from "./data/held";
import type {
  FetchedAnswer,
  SharedAnswer,
  SharedFetchRequest,
} from "../core/freshness/sharedFetch";

// The CI runs of the user's PRs (024 FR-008), on top of 019b: the idle read is the project builds
// read of the sidebar (API-BLD-8, one shared record per `idlePollIntervalSeconds`), so the store
// sends no read of its own while nothing runs. While a run is queued or running, only those runs
// are read by id every `pollIntervalSeconds`. The usual duration of a running pipeline comes from
// the succeeded runs (cached an hour) and its step from the build timeline (a minute per run, the
// same `ActiveRunsLoader` as the branch runs when the caller passes the same one). Manual runs and
// the runs queued by the merge of one of the user's PRs are read on the side while
// `ci.branchRunsHours` > 0: every 2 minutes while one is going, every 115 s otherwise.

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
/** Runs read by the side reads (the OLD cap of a branch read). */
export const SIDE_READS_TOP = 200;
/** The project read goes back this far at least, so a shared record of another window covers our check. */
export const RECENT_WINDOW_MS = HOUR_MS;

/** The `kind` the idle project read uses in the shared fetch: the sidebar's read must use the same one. */
export const PROJECT_BUILDS_KIND = "projectPrBuilds";

export interface PrRunsDeps {
  /** The shared fetch of 006: one read per interval for all the windows of a project. */
  fetch: { run<T>(req: SharedFetchRequest<T>): Promise<SharedAnswer<T>> };
  /** API-BLD-8, the project's PR builds since `minTime`, newest first. */
  projectBuilds: (org: string, project: string, minTime: string, top: number) => Promise<CiBuild[]>;
  /** The data layer of an organization (036/FR-012); absent: the store holds its own (tests). */
  layer?: (org: string) => DataLayer;
  /** API-BLD-2, the runs of one PR (a PR seen for the first time). */
  prBuilds: (org: string, project: string, prId: number) => Promise<CiBuild[]>;
  /** API-BLD-10, chunks of 100 inside. */
  buildsByIds: (org: string, project: string, ids: readonly number[]) => Promise<CiBuild[]>;
  /** API-BLD-11 */
  succeededBuilds: (
    org: string,
    project: string,
    definitionIds: readonly number[],
    top: number,
  ) => Promise<CiBuild[]>;
  /** API-BLD-5, the read of `branchRunsStore`. */
  timeline: (org: string, project: string, buildId: number) => Promise<readonly ProgressRecord[]>;
  /** API-BLD-12; without them no side read is made. */
  manualBuilds?: (org: string, project: string, minTime: string, top: number) => Promise<CiBuild[]>;
  pushBuilds?: (org: string, project: string, minTime: string, top: number) => Promise<CiBuild[]>;
  /** `ciSettings()`, read at every tick (a changed setting applies at the next one). */
  settings: () => {
    pollIntervalSeconds: number;
    idlePollIntervalSeconds: number;
    branchRunsHours: number;
  };
  /** Adds the tests, failed step and coverage of the finished runs (021 holds them): optional. */
  details?: (runs: RunModel[]) => Promise<RunModel[]>;
  /** Pass the loader of `BranchRunsStore` so a run's step is read once a minute for both. */
  loader?: ActiveRunsLoader;
  now?: () => number;
}

export interface PrRunsInput {
  connection: { org: string; project: string } | undefined;
  /** The signed-in user (manual runs are the user's own). */
  meId: string;
  /** PRs linked to the cards, whoever made them. */
  linkedIds: readonly number[];
  /** The user's active PRs; their runs get a step and are the ones the notifications are about. */
  own: readonly FollowedPullRequest[];
  /** The user's completed PRs: only for the runs their merge queued. */
  completed?: readonly FollowedPullRequest[];
  /** PRs whose running step is read (the user's and those to review); default: the own PRs. */
  stepIds?: ReadonlySet<number>;
}

/** What is known of the PR runs. */
export interface PrRunsSnapshot {
  /** Newest run of each pipeline, by PR id. */
  runs: ReadonlyMap<number, RunModel[]>;
  /** Runs the user queued by hand. */
  branchRuns: readonly BranchRun[];
  /** Runs queued by the merge of one of the user's PRs. */
  mergeRuns: readonly MergeRun[];
}

/** The run of a build; undefined for one without a pipeline. */
export function toBuildRun(build: CiBuild): BuildRun | undefined {
  if (!build.definition) return undefined;
  const who = build.requestedFor;
  const id = who?.id ?? who?.uniqueName;
  return {
    id: build.id,
    definition: { id: build.definition.id, name: build.definition.name },
    status: (build.status ?? "completed") as BuildRun["status"],
    ...(build.result ? { result: build.result as BuildRun["result"] } : {}),
    ...(build.queueTime ? { queueTime: build.queueTime } : {}),
    ...(build.startTime ? { startTime: build.startTime } : {}),
    ...(build.finishTime ? { finishTime: build.finishTime } : {}),
    webUrl: build._links?.web?.href ?? "",
    ...(build.sourceBranch ? { sourceBranch: build.sourceBranch } : {}),
    ...(build.reason ? { reason: build.reason } : {}),
    ...(build.triggerInfo ? { triggerInfo: build.triggerInfo } : {}),
    ...(build.sourceVersion ? { sourceVersion: build.sourceVersion } : {}),
    ...(who?.displayName || id
      ? { requestedFor: { displayName: who?.displayName ?? id ?? "", ...(id ? { id } : {}) } }
      : {}),
  };
}

const toBuildRuns = (builds: readonly CiBuild[]): BuildRun[] =>
  builds.flatMap((b) => toBuildRun(b) ?? []);
const isBuildList = (answer: unknown): answer is CiBuild[] => Array.isArray(answer);

export class PrRunsStore {
  private readonly sync = new PullRequestRunsSync();
  private readonly tracker = new RunsTracker();
  private readonly loader: ActiveRunsLoader;
  private readonly poller: RunsPoller;
  private input: PrRunsInput | undefined;
  private followedKey = "";
  /** The snapshot is a row of the organization's data layer (036/FR-012). */
  private readonly layer: StoreLayer;
  private readonly snapshotCell: HeldCell<PrRunsSnapshot>;
  private get current(): PrRunsSnapshot {
    return this.snapshotCell.get() ?? { runs: new Map(), branchRuns: [], mergeRuns: [] };
  }
  private set current(v: PrRunsSnapshot) {
    this.snapshotCell.set(v);
  }
  private readonly changed = new Emitter<PrRunsSnapshot>();
  private readonly finished = new Emitter<readonly FinishedRun[]>();
  /** The snapshot changed (after a refresh). */
  readonly onDidChange = this.changed.event;
  /** Runs that finished since the previous refresh (not the first read): the notifications' source. */
  readonly onDidFinish = this.finished.event;

  constructor(private readonly deps: PrRunsDeps) {
    this.layer = new StoreLayer(deps.layer);
    this.snapshotCell = new HeldCell<PrRunsSnapshot>(this.layer.current, "runs", "prRuns");
    this.loader = deps.loader ?? new ActiveRunsLoader();
    this.poller = new RunsPoller({
      settings: () => {
        const s = deps.settings();
        return { fastSeconds: s.pollIntervalSeconds, idleSeconds: s.idlePollIntervalSeconds };
      },
      hasActive: () => this.hasActive,
      refresh: () => this.refresh(),
      onFinished: async (list) => this.finished.fire(list),
    });
  }

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  get snapshot(): PrRunsSnapshot {
    return this.current;
  }

  /** The newest run of each pipeline of one PR; empty when none is known. */
  runsOf(pullRequestId: number): readonly RunModel[] {
    return this.current.runs.get(pullRequestId) ?? [];
  }

  /** A run is queued or running, in a PR or a side read: the poll is fast. */
  get hasActive(): boolean {
    const active = (run: RunModel) => run.state === "queued" || run.state === "running";
    return (
      [...this.current.runs.values()].some((runs) => runs.some(active)) ||
      this.current.branchRuns.some(({ run }) => active(run)) ||
      this.current.mergeRuns.some(({ run }) => active(run))
    );
  }

  /** What the store follows: set at every change (cards, own PRs); a new PR loads at once. */
  setInput(input: PrRunsInput | undefined): Promise<void> {
    this.input = input;
    if (input?.connection) this.layer.use(input.connection.org);
    const key = input
      ? JSON.stringify([
          input.connection,
          [...input.linkedIds].sort((a, b) => a - b),
          input.own.map((p) => p.id).sort((a, b) => a - b),
          (input.completed ?? []).map((p) => p.id).sort((a, b) => a - b),
        ])
      : "";
    const changed = key !== this.followedKey;
    this.followedKey = key;
    if (!input?.connection) {
      this.clear();
      return Promise.resolve();
    }
    return changed ? this.poller.tick() : Promise.resolve();
  }

  /** Starts the polling (fast while a run goes, idle otherwise, never when idle is 0 and nothing goes). */
  start(): Promise<void> {
    return this.poller.tick();
  }

  /** Reloads now (the Refresh command, a changed setting). */
  tick(): Promise<void> {
    return this.poller.tick();
  }

  /** Re-plans the next tick after a setting changed. */
  reschedule(): void {
    this.poller.schedule();
  }

  clear(): void {
    this.sync.forget();
    this.tracker.runs = new Map();
    this.tracker.branchRuns = [];
    this.tracker.mergeRuns = [];
    this.current = { runs: new Map(), branchRuns: [], mergeRuns: [] };
    this.changed.fire(this.current);
  }

  dispose(): void {
    this.poller.dispose();
    this.changed.dispose();
    this.finished.dispose();
  }

  /**
   * One reload: the runs of the followed PRs and the side reads. Returns what finished since the last
   * one; undefined when skipped (a reload is going, or nothing is followed).
   */
  async refresh(): Promise<FinishedRun[] | undefined> {
    const input = this.input;
    const connection = input?.connection;
    if (!input || !connection) return undefined;
    this.tracker.follow([...input.own], [...(input.completed ?? [])]);
    const ids = [...new Set([...input.linkedIds, ...this.tracker.extraIds])];
    const finished = await this.tracker.refresh(ids, (all) =>
      this.fetchSnapshot(connection, input, all),
    );
    if (finished === undefined) return undefined;
    this.current = {
      runs: this.tracker.runs,
      branchRuns: this.tracker.branchRuns,
      mergeRuns: this.tracker.mergeRuns,
    };
    this.changed.fire(this.current);
    return finished;
  }

  private async fetchSnapshot(
    connection: { org: string; project: string },
    input: PrRunsInput,
    ids: number[],
  ) {
    const { org, project } = connection;
    const now = this.now();
    const going = this.sync.hasActive;
    const source: PullRequestRunsSource = {
      getPullRequestBuilds: async (id) => toBuildRuns(await this.deps.prBuilds(org, project, id)),
      getRecentPullRequestBuilds: async (since, top) =>
        toBuildRuns(await this.recent(org, project, since, top, now)),
      getBuildsByIds: async (list) => toBuildRuns(await this.deps.buildsByIds(org, project, list)),
    };
    const builds = await this.sync.load(source, ids, now, going ? "going" : "idle");
    const stepIds = input.stepIds ?? new Set(input.own.map((p) => p.id));
    const activeSource: ActiveRunsSource = {
      getBuildTimeline: (id) => this.deps.timeline(org, project, id),
      getSucceededPullRequestBuilds: async (definitionId, top) =>
        toBuildRuns(await this.deps.succeededBuilds(org, project, [definitionId], top)),
    };
    const enrich = async (runs: RunModel[], withStep: boolean) => {
      const detailed = this.deps.details ? await this.deps.details(runs) : runs;
      return this.loader.enrich(activeSource, detailed, withStep, now);
    };
    const pullRequests = new Map(
      await Promise.all(
        [...builds].map(
          async ([id, list]) => [id, await enrich(list.map(toRunModel), stepIds.has(id))] as const,
        ),
      ),
    );
    const side = await this.sideReads(connection, input, now, enrich);
    return { pullRequests, ...side };
  }

  /**
   * The idle read: the project's PR builds, through the shared fetch, so the sidebar's own read and every
   * window's answer the same record. The window goes back an hour at least.
   */
  private async recent(
    org: string,
    project: string,
    since: Date,
    top: number,
    now: number,
  ): Promise<CiBuild[]> {
    const idle = this.deps.settings().idlePollIntervalSeconds;
    const minTime = new Date(Math.min(since.getTime(), now - RECENT_WINDOW_MS)).toISOString();
    const answer = await this.deps.fetch.run<CiBuild[]>({
      org,
      project,
      kind: PROJECT_BUILDS_KIND,
      intervalMs: Math.max(idle, 1) * 1000,
      valid: isBuildList,
      fetch: async (): Promise<FetchedAnswer<CiBuild[]>> => ({
        answer: await this.deps.projectBuilds(
          org,
          project,
          minTime,
          Math.max(top, RECENT_RUNS_TOP),
        ),
        asOf: new Date(this.now()).toISOString(),
      }),
    });
    return answer.answer;
  }

  /** Manual and post-merge runs: undefined (not fetched) leaves the last known ones in the tracker. */
  private async sideReads(
    { org, project }: { org: string; project: string },
    input: PrRunsInput,
    now: number,
    enrich: (runs: RunModel[], withStep: boolean) => Promise<RunModel[]>,
  ): Promise<{ branchRuns?: BranchRun[]; mergeRuns?: MergeRun[] }> {
    const hours = this.deps.settings().branchRunsHours;
    if (hours <= 0) {
      return { branchRuns: [], mergeRuns: [] };
    }
    const minTime = new Date(now - hours * HOUR_MS).toISOString();
    const intervalMs = this.sideGoing() ? SIDE_READS_ACTIVE_MS : SIDE_READS_IDLE_MS;
    const read = async (
      kind: string,
      get: ((o: string, p: string, t: string, n: number) => Promise<CiBuild[]>) | undefined,
    ): Promise<BuildRun[] | undefined> => {
      if (!get) return undefined;
      try {
        const answer = await this.deps.fetch.run<CiBuild[]>({
          org,
          project,
          kind,
          intervalMs,
          valid: isBuildList,
          fetch: async () => ({
            answer: await get(org, project, minTime, SIDE_READS_TOP),
            asOf: new Date(this.now()).toISOString(),
          }),
        });
        return toBuildRuns(answer.answer);
      } catch {
        return undefined;
      }
    };
    const ownPrIds = [
      ...new Set([...input.own.map((p) => p.id), ...(input.completed ?? []).map((p) => p.id)]),
    ];
    const [manual, pushes] = await Promise.all([
      read(`manualRuns:${input.meId}`, this.deps.manualBuilds),
      // Without own PRs no merge can match: no request
      ownPrIds.length ? read("pushRuns", this.deps.pushBuilds) : Promise.resolve([] as BuildRun[]),
    ]);
    const mine = manual?.filter(
      (b) =>
        !b.sourceBranch?.startsWith("refs/pull/") &&
        (!b.requestedFor?.id || b.requestedFor.id === input.meId),
    );
    const withRuns = async <T extends { run: RunModel }>(entries: T[]): Promise<T[]> => {
      const runs = await enrich(
        entries.map(({ run }) => run),
        false,
      );
      return entries.map((entry, i) => ({ ...entry, run: runs[i] ?? entry.run }));
    };
    return {
      ...(mine ? { branchRuns: await withRuns(latestBranchRuns(mine)) } : {}),
      ...(pushes ? { mergeRuns: await withRuns(mergeRuns(pushes, ownPrIds)) } : {}),
    };
  }

  /** One of the side runs is going: their reads are every 2 minutes. */
  private sideGoing(): boolean {
    const going = (run: RunModel) => run.state === "running" || run.state === "queued";
    return (
      this.current.branchRuns.some(({ run }) => going(run)) ||
      this.current.mergeRuns.some(({ run }) => going(run))
    );
  }
}
