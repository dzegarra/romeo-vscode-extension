import * as vscode from "vscode";
import {
  ciRunGroups,
  ciTooltipParts,
  currentBranchState,
  type CiRunGroup,
} from "../core/ci/ciTooltip";
import { ciItemColors, ciStatusText, countRunStates } from "../core/ci/pipelines";
import { STATUS_BAR_PRIORITY } from "../core/statusBar/order";
import type { PrRunsSnapshot } from "../store/prRunsStore";
import { affectsCi } from "./settings";

// The CI runs in the status bar (024 US2, OLD `pipelineStatusBar`): "CI ❌ 1 ↻ 1 ✅ 2", coloured by
// the runs of the checked-out branch, a tooltip per PR; a click runs `pickCiRun`. Just right of
// 011's item (`STATUS_BAR_PRIORITY.ci`), so 026's worktree item keeps its place. It reads what
// `PrRunsStore` holds: no request of its own.

export const PICK_CI_RUN = "romeo-azdo.pickCiRun";

export interface PullRequestInfo {
  title: string;
  /** E.g. "refs/heads/feature/x" */
  sourceRefName?: string;
  webUrl?: string;
}

/** The groups of runs of a snapshot: PRs (the checked-out branch's first), merges, runs by hand. */
export function ciGroupsOf(
  snapshot: PrRunsSnapshot,
  info: (pullRequestId: number) => PullRequestInfo | undefined,
  currentBranch: string | undefined,
): CiRunGroup[] {
  return ciRunGroups({
    pullRequestRuns: [...snapshot.runs].flatMap(([pullRequestId, runs]) =>
      runs.map((run) => ({ pullRequestId, title: "", ...info(pullRequestId), run })),
    ),
    mergeRuns: snapshot.mergeRuns.map(({ pullRequestId, targetBranch, run }) => ({
      pullRequestId,
      targetBranch,
      title: info(pullRequestId)?.title ?? "",
      ...(info(pullRequestId)?.webUrl ? { webUrl: info(pullRequestId)?.webUrl } : {}),
      run,
    })),
    branchRuns: [...snapshot.branchRuns],
    ...(currentBranch ? { currentBranch } : {}),
  });
}

export interface CiStatusBarDeps {
  store: {
    readonly snapshot: PrRunsSnapshot;
    readonly onDidChange: (listener: () => void) => { dispose(): void };
  };
  pullRequest: (id: number) => PullRequestInfo | undefined;
  currentBranch: () => string | undefined;
  /** Fires when the checked-out branch may have changed. */
  onDidChangeBranch: (listener: () => void) => { dispose(): void };
  /** `ci.showInStatusBar` */
  enabled: () => boolean;
  now?: () => Date;
}

export class CiStatusBar implements vscode.Disposable {
  private readonly item = vscode.window.createStatusBarItem(
    "romeo-azdo.ci.runs",
    vscode.StatusBarAlignment.Left,
    STATUS_BAR_PRIORITY.ci,
  );
  private readonly subscriptions: { dispose(): void }[];

  constructor(private readonly deps: CiStatusBarDeps) {
    this.item.name = "Azure DevOps: CI runs";
    this.item.command = { command: PICK_CI_RUN, title: "Pick a CI run" };
    const render = () => this.render();
    this.subscriptions = [
      deps.store.onDidChange(render),
      deps.onDidChangeBranch(render),
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (affectsCi(e)) render();
      }),
    ];
    render();
  }

  /** What the item and the picker list now. */
  groups(): CiRunGroup[] {
    return ciGroupsOf(this.deps.store.snapshot, this.deps.pullRequest, this.deps.currentBranch());
  }

  dispose(): void {
    this.item.dispose();
    for (const s of this.subscriptions) s.dispose();
  }

  private render(): void {
    const groups = this.groups();
    if (!this.deps.enabled() || !groups.length) {
      this.item.hide();
      return;
    }
    const counts = countRunStates(groups.flatMap((g) => g.runs.map((r) => r.state)));
    this.item.text = ciStatusText(counts);
    const colors = ciItemColors(currentBranchState(groups));
    this.item.backgroundColor = colors.background && new vscode.ThemeColor(colors.background);
    this.item.color = colors.foreground && new vscode.ThemeColor(colors.foreground);
    const tooltip = new vscode.MarkdownString(undefined, true);
    for (const part of ciTooltipParts(groups, counts, (this.deps.now ?? (() => new Date()))())) {
      if (part.kind === "md") tooltip.appendMarkdown(part.value);
      else tooltip.appendText(part.value);
    }
    this.item.tooltip = tooltip;
    this.item.show();
  }
}
