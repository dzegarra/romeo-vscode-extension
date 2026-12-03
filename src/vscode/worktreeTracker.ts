import * as vscode from "vscode";
import type { PullRequestAnswer } from "../core/answers";
import type { Emitter } from "../core/emitter";
import {
  classifyWorktrees,
  hygieneReasonsText,
  newlyStale,
  pruneOrigins,
  staleKey,
  recordOrigin,
  worktreesToNotify,
  type BranchFacts as GitBranchFacts,
  type ClassifiedWorktree,
  type KnownWorkItem,
  type WorktreeOrigin,
} from "../core/worktrees/hygiene";
import {
  activeOwnPullRequestIds,
  activeReviewsOf,
  closedReviewedPullRequests,
  knownPullRequests,
  knownWorkItems,
} from "../core/worktrees/inputs";
import {
  removableWorktrees,
  samePath,
  worktreeLabel,
  type Worktree,
} from "../core/worktrees/worktrees";
import type { WorkItemCard } from "../core/myWork/model";
import type { BranchFacts, Known, PullRequestFacts } from "../core/sidebar/inputs";
import { affectsWorktrees, WORKTREE_COMMANDS, worktreeSettings } from "./settings";
import type { GitWindowState } from "./gitState";
import { gitApi } from "./gitState";
import {
  listWorktrees,
  readBranchFacts,
  setGitPath,
  worktreeHasChangesInBackground,
} from "./worktreeGit";
import type { NewWorktreeOrigin } from "./worktreeOrigins";

// 026 US3: the worktrees of the open repository, classified (a port of the old WorktreeTracker). Origins
// (what each worktree the extension made is for) live in `globalState`, so every window sees them. The inputs are
// read from the stores that already hold them (the user's PRs, the project's active list, the work item list):
// no request to Azure DevOps, ever (FR-008). Local git is read on the repository-change triggers; `git status`
// per worktree at most every 5 minutes and only while the Worktrees view is shown or a notification is due.

/** Origins of the worktrees the extension made (all repositories: the paths are absolute). */
export const ORIGINS_KEY = "worktrees.origins";
/** The stale worktrees already notified, per main working tree (key suffix). */
export const NOTIFIED_KEY_PREFIX = "worktrees.staleNotified:";
/** The `git status` of the worktrees is read again after this long. */
const STATUS_MAX_AGE_MS = 5 * 60 * 1000;

/** The view's own focus command, which VS Code makes for a view id (registered with the view, T009). */
export const SHOW_WORKTREES_COMMAND = "romeo-azdo.worktrees.focus";

/** The parts of the extension the tracker reads. */
export interface WorktreeTrackerDeps {
  state: vscode.Memento;
  git: { readonly state: GitWindowState; onDidChange: vscode.Event<unknown> };
  pullRequests: {
    readonly value: PullRequestFacts;
    readonly active: Known<{ prs: PullRequestAnswer[]; complete: boolean }>;
    readonly reviewedClosed: Known<PullRequestAnswer[]>;
    onDidChange: Emitter<unknown>["event"];
  };
  /** The work item list: the cards, or undefined while it is not loaded. */
  cards: () => WorkItemCard[] | undefined;
  onDidChangeCards: (listener: () => void) => { dispose(): void };
  branches: { readonly facts: BranchFacts; onDidChange: Emitter<unknown>["event"] };
  meId: () => string | undefined;
  /** Remove Worktree of the notification: asks first, never forces. */
  removeWorktree: (root: string, worktree: Worktree) => Promise<boolean>;
}

function isOrigin(value: unknown): value is WorktreeOrigin {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.path === "string" &&
    typeof v.branch === "string" &&
    typeof v.kind === "string" &&
    typeof v.id === "number" &&
    typeof v.createdAt === "string"
  );
}

const signatureOf = (worktrees: readonly Worktree[]): string =>
  worktrees.map((w) => `${w.path}|${w.branch ?? ""}|${String(w.prunable)}`).join("\n");

export class WorktreeTracker implements vscode.Disposable {
  private readonly changed = new vscode.EventEmitter<void>();
  /** Fires when the classified list changes (the view and the status bar read `list()`). */
  readonly onDidChange = this.changed.event;
  private worktrees: Worktree[] = [];
  private classified: ClassifiedWorktree[] = [];
  private classifiedSignature = "";
  private branchFacts = new Map<string, GitBranchFacts>();
  private dirtyFolders: string[] = [];
  /** The folders whose status was read, and when. */
  private statusAt = 0;
  private statusSignature = "";
  /** The list and branch facts were read once: what is stale is not a guess any more. */
  private gitRead = false;
  private gitPathSet = false;
  private viewShown = false;
  /** The last answer of the work item list: a reload keeps it, so the rows do not flip to "in use" and back. */
  private lastWorkItems: KnownWorkItem[] | undefined;
  private reading: Promise<void> | undefined;
  private nudges: Promise<void> = Promise.resolve();
  private readonly subscriptions: { dispose(): void }[];

  constructor(private readonly deps: WorktreeTrackerDeps) {
    const reread = () => void this.readGit(false);
    const reclassify = () => this.classify();
    this.subscriptions = [
      this.changed,
      deps.git.onDidChange(reread),
      deps.branches.onDidChange(reread),
      deps.pullRequests.onDidChange(reclassify),
      deps.onDidChangeCards(reclassify),
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (affectsWorktrees(e)) reclassify();
      }),
    ];
    reread();
  }

  dispose(): void {
    for (const s of this.subscriptions) s.dispose();
  }

  /** The worktrees that could be removed, classified (not the main one, nor those open in this window). */
  list(): ClassifiedWorktree[] {
    return this.classified;
  }

  /** The worktrees of the repository as git lists them (main first), for the status bar. */
  allWorktrees(): readonly Worktree[] {
    return this.worktrees;
  }

  /** The folder of the main working tree, once git was read. */
  mainFolder(): string | undefined {
    return this.worktrees.at(0)?.path;
  }

  find(folder: string): ClassifiedWorktree | undefined {
    return this.classified.find((c) => samePath(c.worktree.path, folder));
  }

  /** The Worktrees view is shown or hidden: `git status` is read only while it is shown (FR-008). */
  setViewVisible(shown: boolean): void {
    if (shown === this.viewShown) return;
    this.viewShown = shown;
    if (shown) void this.readGit(false);
  }

  /** Remembers what a worktree the extension has just created is for (WORKTREE-ORIGIN-1). */
  async recordOrigin(origin: NewWorktreeOrigin): Promise<void> {
    await this.deps.state.update(
      ORIGINS_KEY,
      recordOrigin(this.origins(), { ...origin, createdAt: new Date().toISOString() }),
    );
    void this.readGit(true);
  }

  /** Lists the worktrees and reads git again (Refresh of the view, the pickers). Reads nothing remote. */
  async refresh(): Promise<void> {
    await this.readGit(true);
  }

  private origins(): WorktreeOrigin[] {
    const stored = this.deps.state.get<unknown>(ORIGINS_KEY);
    return Array.isArray(stored) ? stored.filter(isOrigin) : [];
  }

  private root(): string | undefined {
    const git = this.deps.git.state;
    return git.kind === "repository" ? git.root : undefined;
  }

  private openFolders(): string[] {
    return (vscode.workspace.workspaceFolders ?? []).map((f) => f.uri.fsPath);
  }

  /** The id of the open repository on the server, from 007's facts; undefined while not known. */
  private repoId(): string | undefined {
    const { current, worktrees } = this.deps.branches.facts;
    if (current.status === "known" && current.value) return current.value.repoId;
    if (worktrees.status === "known") return worktrees.value.at(0)?.repoId;
    return undefined;
  }

  private async readGit(force: boolean): Promise<void> {
    if (this.reading) {
      await this.reading;
      if (!force) return;
    }
    this.reading = this.runReadGit(force).finally(() => {
      this.reading = undefined;
    });
    await this.reading;
  }

  private async runReadGit(force: boolean): Promise<void> {
    const root = this.root();
    if (!root || !vscode.workspace.isTrusted) {
      this.worktrees = [];
      this.gitRead = false;
      this.classify();
      return;
    }
    try {
      if (!this.gitPathSet) {
        this.gitPathSet = true;
        setGitPath((await gitApi())?.git?.path);
      }
      this.worktrees = await listWorktrees(root);
      this.branchFacts = await readBranchFacts(root).catch(() => new Map());
    } catch {
      // Old git or not a repository: nothing is listed, nothing is stale
      this.worktrees = [];
      this.classify();
      return;
    }
    this.gitRead = true;
    this.classify(); // the rows first; the status of each worktree follows
    if (force || this.statusDue()) await this.readStatus(force);
  }

  /** `git status` is wanted while the view is shown or a worktree waits for its notification. */
  private statusWanted(): boolean {
    return this.viewShown || this.pendingNotification();
  }

  private pendingNotification(): boolean {
    const main = this.mainFolder();
    if (!main || !worktreeSettings().notifyWhenStale) return false;
    const done = new Set(this.deps.state.get<string[]>(NOTIFIED_KEY_PREFIX + main) ?? []);
    return this.classified.some((c) => c.cls === "removable" && !done.has(staleKey(c.worktree)));
  }

  private statusDue(): boolean {
    if (!this.statusWanted()) return false;
    return (
      signatureOf(this.worktrees) !== this.statusSignature ||
      Date.now() - this.statusAt > STATUS_MAX_AGE_MS
    );
  }

  private async readStatus(force: boolean): Promise<void> {
    if (!force && !this.statusWanted()) return;
    const candidates = removableWorktrees(this.worktrees, this.openFolders()).filter(
      (w) => !w.prunable,
    );
    this.statusAt = Date.now();
    this.statusSignature = signatureOf(this.worktrees);
    const dirty = await Promise.all(
      candidates.map(async (w) =>
        (await worktreeHasChangesInBackground(w.path).catch(() => false)) ? w.path : undefined,
      ),
    );
    this.dirtyFolders = dirty.filter((f): f is string => !!f);
    this.classify();
  }

  private workItems(repoId: string | undefined): KnownWorkItem[] | undefined {
    const cards = this.deps.cards();
    if (cards && repoId) this.lastWorkItems = knownWorkItems(cards, repoId);
    return repoId ? this.lastWorkItems : undefined;
  }

  private classify(): void {
    const { pullRequests } = this.deps;
    const known = this.origins();
    const origins = pruneOrigins(known, this.worktrees);
    if (origins.length !== known.length) void this.deps.state.update(ORIGINS_KEY, origins);

    const repoId = this.repoId();
    const meId = this.deps.meId();
    const mine = pullRequests.value.mine;
    const workItems = this.workItems(repoId);
    // Unknown sources stay undefined: "in use", never "can be removed" (constitution II)
    this.classified = classifyWorktrees({
      worktrees: this.worktrees,
      openFolders: this.openFolders(),
      origins,
      branchFacts: this.branchFacts,
      dirtyFolders: this.dirtyFolders,
      pullRequests: repoId
        ? [
            ...knownPullRequests(mine, pullRequests.value.linked, repoId),
            ...closedReviewedPullRequests(pullRequests.reviewedClosed, repoId),
          ]
        : [],
      activeReviews:
        repoId && meId ? activeReviewsOf(pullRequests.active, meId, repoId) : undefined,
      activeOwnPullRequests: repoId ? activeOwnPullRequestIds(mine, repoId) : undefined,
      workItems,
      now: Date.now(),
      idleDays: worktreeSettings().idleDays,
    });

    const signature = JSON.stringify(
      this.classified.map((c) => [
        c.worktree.path,
        c.worktree.branch,
        c.cls,
        c.reasons,
        c.owner,
        c.dirty,
        c.lastCommitAt,
      ]),
    );
    if (signature !== this.classifiedSignature) {
      this.classifiedSignature = signature;
      this.changed.fire();
    }

    // Every source has answered (loaded or failed) and git was read: what is stale now is not a guess
    const ready =
      this.gitRead &&
      workItems !== undefined &&
      mine.status !== "unknown" &&
      pullRequests.active.status !== "unknown";
    const main = this.mainFolder();
    if (ready && main)
      this.nudges = this.nudges.then(() => this.nudge(main)).catch(() => undefined);
  }

  // WORKTREE-NUDGE-1: once per worktree path per main folder; FR-005: no merge-notification check
  private async nudge(main: string): Promise<void> {
    const stateKey = NOTIFIED_KEY_PREFIX + main;
    const previous = this.deps.state.get<string[]>(stateKey);
    const { notify: newly, baseline } = newlyStale(previous, this.classified);
    if (JSON.stringify(previous) !== JSON.stringify(baseline)) {
      await this.deps.state.update(stateKey, baseline);
    }
    const notify = worktreesToNotify(newly, () => false);
    if (!notify.length || !worktreeSettings().notifyWhenStale) return;
    const first = notify.at(0);
    if (notify.length === 1 && first) void this.showOne(first);
    else void this.showMany(notify);
  }

  private async showMany(items: ClassifiedWorktree[]): Promise<void> {
    const picked = await vscode.window.showInformationMessage(
      `${String(items.length)} worktrees can be removed: ${items
        .map((i) => worktreeLabel(i.worktree))
        .join(", ")}`,
      "Clean Up…",
    );
    if (picked) await vscode.commands.executeCommand(WORKTREE_COMMANDS.cleanUp);
  }

  private async showOne(item: ClassifiedWorktree): Promise<void> {
    const changes = item.dirty ? " It has uncommitted changes." : "";
    const picked = await vscode.window.showInformationMessage(
      `The worktree of ${worktreeLabel(item.worktree)} can be removed: ${hygieneReasonsText(item.reasons)}.${changes}`,
      "Remove Worktree",
      "Show Worktrees",
    );
    const root = this.root();
    if (picked === "Remove Worktree" && root) {
      if (await this.deps.removeWorktree(root, item.worktree)) await this.readGit(true);
    } else if (picked === "Show Worktrees") {
      await vscode.commands.executeCommand(SHOW_WORKTREES_COMMAND);
    }
  }
}
