// The `branchAreas` message the sidebar draws (024 T009): the areas built from the branch runs
// store's snapshots. Pure (no vscode); myWorkView supplies the settings and the user.
import type { CoverageThresholds } from "../core/cards/coverage";
import type { CoverageSummary, RunModel } from "../core/ci/pipelines";
import type { BranchHealth } from "../core/branches/branchHealth";
import type { BranchAreaView } from "../core/branches/branchArea";
import { branchStatus } from "../core/branches/branchStatus";
import type { HostMessage, PageMessage } from "../webview/protocol";
import type { BranchSnapshot } from "../store/branchRunsStore";

export interface BranchAreasContext {
  /** FR-016: whether the areas of a repository are shown (`ci.showBranchStatus`). */
  show: (repositoryId: string) => boolean;
  thresholds: CoverageThresholds;
  /** Identity id of the user, for their runs. */
  userId?: string;
  isMine: (pullRequestId: number) => boolean;
  now: Date;
  /** Failed tests or step of the red runs, by run id. */
  details?: (snapshot: BranchSnapshot) => ReadonlyMap<number, RunModel> | undefined;
  coverage?: (snapshot: BranchSnapshot) => ReadonlyMap<number, CoverageSummary> | undefined;
}

export type BranchAreasMessage = Extract<HostMessage, { type: "branchAreas" }>;

/** Whether a branch is broken now (some pipeline broken and not fixed). */
export const isBroken = (health: BranchHealth): boolean => health.broken.length > 0;

/**
 * One area per branch read (an unknown branch has none), in the store's order, none for a
 * repository whose areas are hidden. A branch read with no run (or that does not exist) gets a calm
 * area with only its head, "No runs yet" (FR-014). `siren` follows the areas shown: hiding stops it.
 */
export function branchAreasMessage(
  snapshots: readonly BranchSnapshot[],
  ctx: BranchAreasContext,
  alarmSound: boolean,
): BranchAreasMessage {
  const areas: BranchAreaView[] = [];
  let broken = false;
  for (const snapshot of snapshots) {
    if (snapshot.status !== "known") continue;
    if (!ctx.show(snapshot.repository.id)) continue;
    const progress = [...snapshot.progress.values()][0];
    const coverage = ctx.coverage?.(snapshot);
    areas.push({
      repositoryId: snapshot.repository.id,
      repository: snapshot.repository.name,
      branch: snapshot.branch,
      thresholds: ctx.thresholds,
      status: branchStatus({
        branch: snapshot.branch,
        runs: snapshot.runs,
        health: snapshot.health,
        known: snapshot.known,
        details: ctx.details?.(snapshot) ?? new Map(),
        progress,
        merges: snapshot.merges,
        ...(coverage ? { coverage } : {}),
        ...(ctx.userId ? { userId: ctx.userId } : {}),
        isMine: ctx.isMine,
        now: ctx.now,
      }),
    });
    if (isBroken(snapshot.health)) broken = true;
  }
  return {
    type: "branchAreas",
    areas,
    showRepositoryNames: new Set(areas.map((a) => a.repositoryId)).size > 1,
    siren: alarmSound && broken,
  };
}

export interface BranchMessageDeps {
  /** Opens a run in the browser. */
  openUrl: (url: string) => void;
  /** Runs a command of the extension. */
  run: (command: string) => void;
}

export const SHOW_WHAT_BROKE_COMMAND = "romeo-azdo.showWhatBrokeBaseBranch";
export const HIDE_BRANCH_STATUS_COMMAND = "romeo-azdo.hideBranchStatus";

/**
 * The page's messages about the areas (already validated by `isPageMessage`): a run opens in the
 * browser, Show What Broke and Hide branch status run their commands (src/commands/ci.ts).
 * Returns whether the message was one of them.
 */
export function handleBranchMessage(message: PageMessage, deps: BranchMessageDeps): boolean {
  switch (message.type) {
    case "openRun":
      deps.openUrl(message.url);
      return true;
    case "showWhatBroke":
      deps.run(SHOW_WHAT_BROKE_COMMAND);
      return true;
    case "hideBranchStatus":
      deps.run(HIDE_BRANCH_STATUS_COMMAND);
      return true;
    default:
      return false;
  }
}
