import * as vscode from "vscode";
import type { GitRepository } from "../core/answers";
import type { WatchedBranch } from "../core/branches/watched";
import { Emitter } from "../core/emitter";
import type { BranchRunsStore } from "../store/branchRunsStore";
import { RUNS_INTERVAL_MS } from "../store/branchRunsStore";
import { affectsCi, ciSettings } from "./settings";
import { watchedRepos } from "./watchedRepos";

// The update cycle of the branch runs store (024 T007 data, T011 first reader): every minute, and
// at once on a connection, folder, trust or setting change, it lists the watched repositories and
// asks the store to read. The store reads only while an interest is on. T009's view calls
// `setInterest("areas", …)` on the same store and `refresh()` here.

const REPOSITORIES_TTL_MS = 10 * 60_000;

export interface BranchWatchDeps {
  store: BranchRunsStore;
  connection: () => { org: string; project: string } | undefined;
  repositories: (org: string, project: string) => Promise<readonly GitRepository[]>;
  /** An event that fires when the connection changes. */
  onConnection: (listener: () => void) => vscode.Disposable;
  now?: () => number;
}

export class BranchWatch implements vscode.Disposable {
  private timer: ReturnType<typeof setInterval> | undefined;
  private readonly subscriptions: vscode.Disposable[];
  private watchedNow: WatchedBranch[] = [];
  private readonly watchedChanged = new Emitter<void>();
  /** The watched branches changed (a cycle listed them again). */
  readonly onDidChangeWatched = this.watchedChanged.event;
  private repos: { key: string; at: number; list: readonly GitRepository[] } | undefined;

  constructor(private readonly deps: BranchWatchDeps) {
    this.syncAlertInterest();
    this.subscriptions = [
      deps.onConnection(() => void this.refresh()),
      vscode.workspace.onDidChangeWorkspaceFolders(() => void this.refresh()),
      vscode.workspace.onDidGrantWorkspaceTrust(() => void this.refresh()),
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (!affectsCi(e)) return;
        this.syncAlertInterest();
        void this.refresh();
      }),
    ];
    this.timer = setInterval(() => void this.refresh(), RUNS_INTERVAL_MS);
    void this.refresh();
  }

  /** The branches over every watched repository, as the last cycle listed them (the timeline's lanes). */
  watched(): WatchedBranch[] {
    return this.watchedNow;
  }

  private setWatched(list: WatchedBranch[]): void {
    const same = JSON.stringify(list) === JSON.stringify(this.watchedNow);
    this.watchedNow = list;
    if (!same) this.watchedChanged.fire();
  }

  /** `ci.baseBranchAlert` is the alert's interest (no read for it while off). */
  private syncAlertInterest(): void {
    this.deps.store.setInterest("alert", ciSettings().baseBranchAlert);
  }

  /** One cycle now; `force` skips the age of the shared record (the Refresh command). */
  async refresh(force = false): Promise<void> {
    const connection = this.deps.connection();
    try {
      if (!connection || !this.deps.store.interested) {
        this.setWatched([]);
        await this.deps.store.update({ connection, branches: [], ignoredPipelines: [] });
        return;
      }
      const repositories = await this.repositoriesOf(connection);
      const watched = await watchedRepos({ ...connection, repositories });
      this.setWatched(watched.flatMap((w) => w.branches));
      await this.deps.store.update({
        connection,
        branches: watched.flatMap((w) => w.branches),
        ignoredPipelines: ciSettings().baseBranchIgnoredPipelines,
        ...(force ? { force } : {}),
      });
    } catch {
      // A failed read leaves the branches unknown; the next cycle tries again
    }
  }

  private async repositoriesOf(c: { org: string; project: string }): Promise<GitRepository[]> {
    const now = (this.deps.now ?? Date.now)();
    const key = `${c.org}/${c.project}`.toLowerCase();
    if (!this.repos || this.repos.key !== key || now - this.repos.at > REPOSITORIES_TTL_MS)
      this.repos = { key, at: now, list: await this.deps.repositories(c.org, c.project) };
    return [...this.repos.list];
  }

  dispose(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    for (const s of this.subscriptions) s.dispose();
    this.watchedChanged.dispose();
  }
}
