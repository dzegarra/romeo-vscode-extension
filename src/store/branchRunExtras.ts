import { HISTORY_RUNS } from "../core/branches/branchStatus";
import { toRunModel, isRed } from "../core/branches/branchHealth";
import type { CoverageSummary, RunModel } from "../core/ci/pipelines";
import { runState } from "../core/ci/pipelines";
import { Emitter } from "../core/emitter";
import type { BranchSnapshot } from "./branchRunsStore";

// What the branch areas show of a finished run besides its state: why a red run failed and the
// coverage of a green one (024). Read once per run id; a read that throws stays absent and is
// tried again at the next update. A green run with no coverage yet is asked again while it is
// recent (the report can arrive after the run), then it is "none".

const KEPT = 300;
export const COVERAGE_RETRY_MS = 15 * 60_000;

export interface BranchRunExtrasDeps {
  coverage: (org: string, project: string, buildId: number) => Promise<CoverageSummary | undefined>;
  enrich: (connection: { org: string; project: string }, runs: RunModel[]) => Promise<RunModel[]>;
  now?: () => number;
}

type Connection = { org: string; project: string };
type Run = BranchSnapshot["runs"][number];

/** The finished runs the areas list (newest first, `HISTORY_RUNS` of them): the only ones read. */
const listed = (runs: readonly Run[]): Run[] =>
  runs
    .filter((r) => r.finishTime)
    .sort((a, b) => (b.finishTime ?? "").localeCompare(a.finishTime ?? ""))
    .slice(0, HISTORY_RUNS);

export class BranchRunExtras {
  private readonly detailsOf = new Map<number, RunModel>();
  private readonly coverageOf = new Map<number, CoverageSummary>();
  /** Green runs read without coverage: no new read once they are old enough. */
  private readonly noCoverage = new Set<number>();
  private readonly inFlight = new Set<number>();
  private readonly changed = new Emitter<void>();
  readonly onDidChange = (l: () => void): { dispose(): void } => this.changed.event(l);

  constructor(private readonly deps: BranchRunExtrasDeps) {}

  clear(): void {
    this.detailsOf.clear();
    this.coverageOf.clear();
    this.noCoverage.clear();
  }

  dispose(): void {
    this.changed.dispose();
  }

  details(snapshot: BranchSnapshot): ReadonlyMap<number, RunModel> {
    return this.pick(snapshot, this.detailsOf);
  }

  coverage(snapshot: BranchSnapshot): ReadonlyMap<number, CoverageSummary> {
    return this.pick(snapshot, this.coverageOf);
  }

  private pick<T>(snapshot: BranchSnapshot, from: ReadonlyMap<number, T>): Map<number, T> {
    const out = new Map<number, T>();
    for (const run of snapshot.runs) {
      const v = from.get(run.id);
      if (v !== undefined) out.set(run.id, v);
    }
    return out;
  }

  update(connection: Connection | undefined, snapshots: readonly BranchSnapshot[]): void {
    if (!connection) return;
    const now = (this.deps.now ?? Date.now)();
    for (const snapshot of snapshots)
      for (const run of listed(snapshot.runs)) {
        if (this.inFlight.has(run.id)) continue;
        const state = runState(run);
        if (isRed(state)) {
          if (!this.detailsOf.has(run.id)) this.startDetails(connection, run);
        } else if (state === "succeeded") {
          if (this.coverageOf.has(run.id)) continue;
          if (this.noCoverage.has(run.id) && !this.recent(run.finishTime, now)) continue;
          this.startCoverage(connection, run.id);
        }
      }
  }

  private recent(finish: string | undefined, now: number): boolean {
    const t = finish ? Date.parse(finish) : NaN;
    return Number.isFinite(t) && now - t < COVERAGE_RETRY_MS;
  }

  private startDetails(c: Connection, run: Run): void {
    this.inFlight.add(run.id);
    void this.deps
      .enrich(c, [toRunModel(run)])
      .then(([model]) => {
        if (model) this.keep(this.detailsOf, run.id, model);
      })
      .catch(() => undefined)
      .finally(() => this.inFlight.delete(run.id));
  }

  private startCoverage(c: Connection, id: number): void {
    this.inFlight.add(id);
    void this.deps
      .coverage(c.org, c.project, id)
      .then((cov) => {
        if (cov) this.keep(this.coverageOf, id, cov);
        else this.noCoverage.add(id);
      })
      .catch(() => undefined)
      .finally(() => this.inFlight.delete(id));
  }

  private keep<T>(into: Map<number, T>, id: number, value: T): void {
    into.set(id, value);
    if (into.size > KEPT) into.delete(into.keys().next().value as number);
    this.changed.fire();
  }
}
