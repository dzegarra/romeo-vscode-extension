import * as vscode from "vscode";
import {
  announcement,
  branchModal,
  modalActions,
  type ModalAction,
} from "../core/branches/branchAlert";
import { branchStatusText, type BrokenPipeline } from "../core/branches/branchHealth";
import { STATUS_BAR_PRIORITY } from "../core/statusBar/order";
import { testsUrl } from "../core/ci/pipelines";
import type { BranchSnapshot } from "../store/branchRunsStore";
import type { ActivityBadge } from "./activityBadge";

// The alert of a broken watched branch (024 US1, FR-013, FR-016): the status bar item first on the
// left, the activity bar badge (+1 per broken branch) and one modal per break. The decisions are in
// core/branches/branchAlert.ts and branchHealth.ts; this file draws them.

export const SHOW_WHAT_BROKE = "romeo-azdo.showWhatBrokeBaseBranch";
/** `globalState` key of the incident keys already announced (any window skips them: SC-002). */
export const NOTIFIED_KEY = "romeo-azdo.ci.notifiedBreaks";

export interface BranchAlertDeps {
  state: Pick<vscode.Memento, "get" | "update">;
  badge: Pick<ActivityBadge, "set">;
  /** `ci.baseBranchAlert`: off hides the item and the badge and shows no modal. */
  alertOn: () => boolean;
  /** `ci.showInStatusBar` */
  itemOn: () => boolean;
  /** Who is signed in: names that match the "completed by" of a breaking run. */
  me: () => readonly string[];
  pullRequestUrl: (repository: { id: string; name: string }, id: number) => string | undefined;
  open: (url: string) => Thenable<unknown> | void;
  now?: () => Date;
}

export interface BrokenEntry {
  snapshot: BranchSnapshot;
  first: BrokenPipeline;
}

/** The broken branches of the snapshots, in the store's order. */
export function brokenEntries(snapshots: readonly BranchSnapshot[]): BrokenEntry[] {
  return snapshots.flatMap((snapshot) => {
    const first = snapshot.status === "known" ? snapshot.health.broken[0] : undefined;
    return first ? [{ snapshot, first }] : [];
  });
}

/** The text of the one item: the first broken branch, "+N" when more, the repository when several are watched. */
export function breakItemText(
  entries: readonly BrokenEntry[],
  snapshots: readonly BranchSnapshot[],
  now: Date,
): string {
  const [head] = entries;
  if (!head) return "";
  const repositories = new Set(snapshots.map((s) => s.repository.id.toLowerCase()));
  const health =
    repositories.size > 1
      ? {
          ...head.snapshot.health,
          branch: `${head.snapshot.repository.name}/${head.snapshot.branch}`,
        }
      : head.snapshot.health;
  const more = entries.length > 1 ? ` +${String(entries.length - 1)}` : "";
  return `${branchStatusText(health, now)}${more}`;
}

const label = (e: BrokenEntry): string => `${e.snapshot.repository.name}/${e.snapshot.branch}`;

export class BranchAlert implements vscode.Disposable {
  private readonly item: vscode.StatusBarItem;
  private snapshots: readonly BranchSnapshot[] = [];
  /** A cycle's announcements run one after the other, so two modals never race on the keys. */
  private announcing: Promise<void> = Promise.resolve();

  constructor(private readonly deps: BranchAlertDeps) {
    this.item = vscode.window.createStatusBarItem(
      "romeo-azdo.ci.branchBreak",
      vscode.StatusBarAlignment.Left,
      STATUS_BAR_PRIORITY.branchBreak,
    );
    this.item.name = "Azure DevOps: broken branch";
    this.item.command = SHOW_WHAT_BROKE;
  }

  /** The first broken branch (what "Show what broke" opens). */
  first(): BrokenEntry | undefined {
    return brokenEntries(this.snapshots)[0];
  }

  /** The URL "Show what broke" opens: the tests with failed tests, else the run. */
  firstUrl(): string | undefined {
    const first = this.first()?.first;
    if (!first) return undefined;
    return modalActions(first, undefined, testsUrl).find((a) => a.kind !== "pullRequest")?.url;
  }

  /** Draws a store snapshot; returns when its modals were answered. */
  update(snapshots: readonly BranchSnapshot[]): Promise<void> {
    this.snapshots = snapshots;
    const entries = this.deps.alertOn() ? brokenEntries(snapshots) : [];
    this.deps.badge.set(
      "branches",
      entries.length,
      entries.map((e) => `${label(e)} is broken`),
    );
    if (!entries.length) {
      this.item.hide();
    } else {
      const now = (this.deps.now ?? (() => new Date()))();
      this.item.text = breakItemText(entries, snapshots, now);
      this.item.tooltip = entries.map((e) => `${label(e)}: ${e.first.pipeline}`).join("\n");
      if (this.deps.itemOn()) this.item.show();
      else this.item.hide();
    }
    if (!entries.length) return this.announcing;
    this.announcing = this.announcing.then(() => this.announce(entries.map((e) => e.snapshot)));
    return this.announcing;
  }

  private async announce(snapshots: readonly BranchSnapshot[]): Promise<void> {
    const now = (this.deps.now ?? (() => new Date()))();
    for (const snapshot of snapshots) {
      // Keys carry the repository, so two repositories with the same branch name stay apart
      const scoped = `${snapshot.repository.id.toLowerCase()}|${snapshot.branch}`;
      const notified = this.deps.state.get<string[]>(NOTIFIED_KEY, []);
      const found = announcement({ ...snapshot.health, branch: scoped }, notified);
      if (!found) continue;
      // Written BEFORE showing: a second window, or the next cycle, skips it
      await this.deps.state.update(NOTIFIED_KEY, found.notified);
      const me = new Set(this.deps.me().map((n) => n.toLowerCase()));
      const mineOf = (id: number) =>
        found.incidents.some(
          (i) =>
            i.brokenBy.pullRequestId === id &&
            !!i.brokenBy.requestedFor &&
            me.has(i.brokenBy.requestedFor.toLowerCase()),
        );
      const modal = branchModal(snapshot.branch, found.incidents, mineOf, now);
      const url =
        modal.pullRequestId === undefined
          ? undefined
          : this.deps.pullRequestUrl(snapshot.repository, modal.pullRequestId);
      const actions: ModalAction[] = modalActions(
        found.incidents[0]!,
        modal.pullRequestId !== undefined && url ? { id: modal.pullRequestId, url } : undefined,
        testsUrl,
      );
      const picked = await vscode.window.showWarningMessage(
        modal.message,
        { modal: true, detail: modal.detail },
        ...actions.map((a) => a.title),
      );
      const action = actions.find((a) => a.title === picked);
      if (action) await this.deps.open(action.url);
    }
  }

  dispose(): void {
    this.item.dispose();
    this.deps.badge.set("branches", 0);
  }
}
