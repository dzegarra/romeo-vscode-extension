/**
 * The CI runs of many PRs with a fixed number of requests (OLD Rule CI-POLL-1, 024 FR-008). No "vscode" import
 *
 * A PR seen for the first time is read alone (its last runs). After that, a check asks one thing for all of them:
 * - idle (no run going): the PR runs of the project queued since the previous check (new pushes, re-queued runs).
 *   The store gives it from the project builds read the sidebar shares, so it costs no request of its own;
 * - going: only the known runs that are queued or running, by id, so they finish.
 */
import { pullRequestBranch, runState, type BuildRun } from "./pipelines";

export interface PullRequestRunsSource {
  /** The last runs of one PR, newest first */
  getPullRequestBuilds(pullRequestId: number): Promise<BuildRun[]>;
  /** The PR runs of the project queued since a time, newest first, at most `top` */
  getRecentPullRequestBuilds(since: Date, top: number): Promise<BuildRun[]>;
  /** These runs as they are now */
  getBuildsByIds(ids: number[]): Promise<BuildRun[]>;
}

/** `idle`: discover the runs queued since the last check; `going`: follow the runs that are not finished */
export type SyncMode = "idle" | "going";

const MS_PER_MINUTE = 60 * 1000;
/** The query of new runs starts this long before the previous check: a run is queued a moment before it is listed */
export const RECENT_RUNS_MARGIN_MS = 2 * MS_PER_MINUTE;
/** Runs asked in the query of new runs; a full page may be cut, so the PRs are then read one by one */
export const RECENT_RUNS_TOP = 200;

/** The newest run of each pipeline, by pipeline name */
export function latestPerPipeline(builds: readonly BuildRun[]): BuildRun[] {
  const latest = new Map<number, BuildRun>();
  for (const build of builds) {
    const current = latest.get(build.definition.id);
    if (!current || (build.queueTime ?? "") > (current.queueTime ?? "")) {
      latest.set(build.definition.id, build);
    }
  }
  return [...latest.values()].sort((a, b) => a.definition.name.localeCompare(b.definition.name));
}

/** Keeps the newest run of each pipeline of the followed PRs */
export class PullRequestRunsSync {
  private readonly builds = new Map<number, BuildRun[]>();
  /** When the last query of new runs (or the first reads) started; undefined: nothing read yet */
  private checkedAt?: number;

  /** Whether a known run is queued or running: the next check is `going` */
  get hasActive(): boolean {
    return [...this.builds.values()].some((runs) =>
      runs.some((run) => ["queued", "running"].includes(runState(run))),
    );
  }

  forget(): void {
    this.builds.clear();
    this.checkedAt = undefined;
  }

  /**
   * The runs of the given PRs (newest of each pipeline). A PR whose runs could not be read is left out (the caller
   * keeps what it knew); PRs not asked any more are forgotten
   */
  async load(
    source: PullRequestRunsSource,
    pullRequestIds: readonly number[],
    now: number,
    mode: SyncMode = "idle",
  ): Promise<Map<number, BuildRun[]>> {
    const ids = [...new Set(pullRequestIds)];
    for (const id of [...this.builds.keys()].filter((known) => !ids.includes(known))) {
      this.builds.delete(id);
    }
    const seen = ids.filter((id) => this.builds.has(id));
    const unseen = ids.filter((id) => !this.builds.has(id));
    let alone = unseen;
    let complete = true;
    if (seen.length > 0) {
      if (mode === "going") {
        // A failed read keeps what is known: the same runs are asked again at the next tick
        await this.readGoing(source, seen);
      } else if (this.checkedAt !== undefined) {
        if (!(await this.readRecent(source, seen, this.checkedAt))) alone = ids;
      } else {
        alone = ids;
      }
    }
    const reads = await Promise.all(
      alone.map(async (id) => {
        try {
          this.builds.set(id, latestPerPipeline(await source.getPullRequestBuilds(id)));
          return true;
        } catch {
          // Asked again next time
          return false;
        }
      }),
    );
    complete = reads.every(Boolean);
    // After a failure the next query of new runs starts from the last check where everything was read
    if (complete && (mode === "idle" || this.checkedAt === undefined)) {
      this.checkedAt = now;
    }
    return new Map(
      ids.flatMap((id) => {
        const builds = this.builds.get(id);
        return builds ? [[id, builds] as const] : [];
      }),
    );
  }

  /** The runs not finished, by id (the source chunks them); false when the read failed */
  private async readGoing(source: PullRequestRunsSource, seen: number[]): Promise<boolean> {
    const active = seen
      .flatMap((id) => this.builds.get(id) ?? [])
      .filter((build) => ["queued", "running"].includes(runState(build)))
      .map((build) => build.id);
    if (active.length === 0) return true;
    try {
      this.merge(seen, await source.getBuildsByIds(active));
      return true;
    } catch {
      return false;
    }
  }

  /** The query of new runs; false when it failed or the new runs may be cut (the PRs are then read one by one) */
  private async readRecent(
    source: PullRequestRunsSource,
    seen: number[],
    since: number,
  ): Promise<boolean> {
    try {
      const recent = await source.getRecentPullRequestBuilds(
        new Date(since - RECENT_RUNS_MARGIN_MS),
        RECENT_RUNS_TOP,
      );
      if (recent.length >= RECENT_RUNS_TOP) return false;
      this.merge(seen, recent);
      return true;
    } catch {
      return false;
    }
  }

  private merge(seen: number[], updates: readonly BuildRun[]): void {
    for (const id of seen) {
      const branch = pullRequestBranch(id);
      const knownIds = new Set((this.builds.get(id) ?? []).map((build) => build.id));
      const fresh = updates.filter(
        (build) => knownIds.has(build.id) || build.sourceBranch === branch,
      );
      // The copy read now replaces the stored one of the same run
      const byId = new Map(
        [...(this.builds.get(id) ?? []), ...fresh].map((build) => [build.id, build]),
      );
      this.builds.set(id, latestPerPipeline([...byId.values()]));
    }
  }
}
