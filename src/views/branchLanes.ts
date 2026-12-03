// The lanes of the watched branches under the Sprint timeline's rows (024 US3, FR-009). The sprint
// going on takes the runs and merges the branch runs store already holds; a past sprint reads them
// once (runs queued within it, and the commits of the branch within it) and keeps them on disk, as
// a past sprint no longer changes. Pure (no vscode): the extension supplies the reads.
import { diskKey, type DiskCache } from "../azdo/diskCache";
import type { CiBuild } from "../azdo/endpoints/builds";
import type { Run } from "../core/branches/branchHealth";
import { branchLane, laneLabel, type BranchLaneView } from "../core/branches/branchLane";
import {
  mergesOfCommits,
  type BranchCommit,
  type BranchMerge,
} from "../core/branches/branchMerges";
import type { WatchedBranch } from "../core/branches/watched";
import { Emitter } from "../core/emitter";
import type { Axis } from "../core/timeline/types";
import { toRun, type BranchSnapshot } from "../store/branchRunsStore";

/** Runs read for one past sprint and one branch. */
const PAST_TOP = 500;

export interface BranchLanesDeps {
  connection: () => { org: string; project: string } | undefined;
  /** The current sprint's runs and merges, as the store holds them. */
  snapshots: () => readonly BranchSnapshot[];
  /** The watched branches over every watched repository (a past sprint reads these). */
  watched: () => readonly WatchedBranch[];
  /** `ci.baseBranchIgnoredPipelines` */
  ignoredPipelines: () => readonly string[];
  /** API-BLD-9 with `maxTime`; `ref` is "refs/heads/<branch>". */
  builds: (
    org: string,
    project: string,
    repositoryId: string,
    ref: string,
    minTime: string,
    top: number,
    maxTime: string,
  ) => Promise<CiBuild[]>;
  /** API-GIT-9, a short branch name. */
  commits: (
    org: string,
    project: string,
    repositoryId: string,
    branch: string,
    from: string,
    to: string,
  ) => Promise<readonly BranchCommit[]>;
  disk?: Pick<DiskCache, "readThrough">;
  now?: () => number;
}

interface PastRead {
  runs: Run[];
  merges: BranchMerge[];
}

const laneId = (repositoryId: string, branch: string) => `${repositoryId.toLowerCase()}|${branch}`;

export class BranchLanes {
  /** Past reads by sprint and branch; `undefined` while reading or after a failure (read once). */
  private readonly past = new Map<string, PastRead | undefined>();
  private readonly changed = new Emitter<void>();
  /** Fires when a past sprint's read arrived: the page draws its lanes. */
  readonly onDidChange = this.changed.event;

  constructor(private readonly deps: BranchLanesDeps) {}

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  /** Forgets what was read (a new connection). */
  clear(): void {
    this.past.clear();
  }

  /**
   * The lanes of the axis drawn: none without runs to show (no area, no lane). A past sprint
   * returns what is held and starts the one read of what is not.
   */
  lanes(axis: Axis | undefined): BranchLaneView[] {
    const days = axis?.days ?? [];
    const first = days[0];
    const last = days[days.length - 1];
    const connection = this.deps.connection();
    if (!axis || !first || !last || !connection) return [];
    const now = this.now();
    const ignored = new Set(this.deps.ignoredPipelines());
    const keep = (runs: readonly Run[]) => runs.filter((r) => !ignored.has(r.pipeline.name));
    const current = last.endMs > now;
    // The sprint going on: what the store holds (no run: no lane, as no area)
    const snapshots = current
      ? this.deps.snapshots().filter((s) => s.status === "known" && s.runs.length > 0)
      : [];
    const watched = current ? [] : this.deps.watched();
    const several =
      new Set([...snapshots, ...watched].map((b) => b.repository.id.toLowerCase())).size > 1;
    const labelOf = (b: WatchedBranch) =>
      laneLabel(b.branch, several ? b.repository.name : undefined);
    const lanes: BranchLaneView[] = snapshots.map((s) =>
      branchLane({
        id: laneId(s.repository.id, s.branch),
        label: labelOf(s),
        runs: keep(s.runs),
        merges: s.merges,
        days,
        now,
        health: s.health,
      }),
    );
    for (const branch of watched) {
      const held = this.readPast(connection, branch, first.startMs, last.endMs);
      if (held?.runs.length)
        lanes.push(
          branchLane({
            id: laneId(branch.repository.id, branch.branch),
            label: labelOf(branch),
            runs: keep(held.runs),
            merges: held.merges,
            days,
            now,
          }),
        );
    }
    return lanes;
  }

  private readPast(
    connection: { org: string; project: string },
    branch: WatchedBranch,
    startMs: number,
    endMs: number,
  ): PastRead | undefined {
    const from = new Date(startMs).toISOString();
    const to = new Date(Math.min(endMs, this.now())).toISOString();
    const key = `${laneId(branch.repository.id, branch.branch)}|${from}|${to}`;
    if (this.past.has(key)) return this.past.get(key);
    this.past.set(key, undefined);
    void this.read(connection, branch, from, to).then(
      (read) => {
        this.past.set(key, read);
        this.changed.fire();
      },
      () => undefined,
    );
    return undefined;
  }

  private async read(
    { org, project }: { org: string; project: string },
    branch: WatchedBranch,
    from: string,
    to: string,
  ): Promise<PastRead> {
    const read = async (): Promise<PastRead> => {
      const [builds, commits] = await Promise.all([
        this.deps.builds(
          org,
          project,
          branch.repository.id,
          `refs/heads/${branch.branch}`,
          from,
          PAST_TOP,
          to,
        ),
        this.deps.commits(org, project, branch.repository.id, branch.branch, from, to),
      ]);
      return {
        runs: builds.flatMap((b) => toRun(b) ?? []),
        merges: mergesOfCommits(commits),
      };
    };
    const key = diskKey(
      org,
      project,
      "branchLane",
      `${branch.repository.id}:${branch.branch}:${from}:${to}`,
    );
    // A past sprint no longer changes: kept as read (the sprint going on is never read here)
    return this.deps.disk
      ? this.deps.disk.readThrough<PastRead>({ key, accept: () => true, read, keep: () => ({}) })
      : read();
  }
}
