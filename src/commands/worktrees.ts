import * as vscode from "vscode";
import { branchProblem, worktreePath } from "../core/reviews/worktree";
import {
  findWorktree,
  mainWorktreeFolder,
  removableWorktrees,
  samePath,
  worktreeLabel,
  worktreeOpenAction,
  type Worktree,
} from "../core/worktrees/worktrees";
import { folderRepository, gitApi } from "../vscode/gitState";
import { worktreeSettings } from "../vscode/settings";
import {
  copyFiles,
  createWorktree,
  listWorktrees,
  removeWorktreeSafely,
  setGitPath,
  worktreeHasChanges,
  writeSetupMarker,
} from "../vscode/worktreeGit";

// 026 US1: Open in worktree and Remove worktree, from the menus of 017 (a card, a task row, a
// branch, a pull request). A port of the old `openOrCreateWorktree` and `removeWorktrees`: the
// worktree of a branch is made next to the main working tree, opened in a new window, and removed
// only after a confirmation that names the changes that would be lost. The branch is always kept.
// The menu runs them through `BranchMenuDeps` (commands/menu.ts), as it runs Checkout.

const REMOVE = "Remove";
const REMOVE_LOSING_CHANGES = "Remove (changes will be lost)";

/** The repository of this window, its folder and the remote its branches come from. */
interface Place {
  root: string;
  remote: string;
}

async function placeOfWindow(): Promise<Place | undefined> {
  if (!vscode.workspace.isTrusted) return undefined; // no git command in an untrusted folder
  const api = await gitApi();
  if (!api || api.state !== "initialized") return undefined;
  const repo = folderRepository(api);
  if (!repo) return undefined;
  setGitPath(api.git?.path);
  const remotes = repo.state.remotes;
  const remote = (remotes.find((r) => r.name === "origin") ?? remotes[0])?.name;
  return remote ? { root: repo.rootUri.fsPath, remote } : undefined;
}

const openFolders = (): string[] =>
  (vscode.workspace.workspaceFolders ?? []).map((f) => f.uri.fsPath);

async function openFolder(folder: string): Promise<void> {
  await vscode.commands.executeCommand("vscode.openFolder", vscode.Uri.file(folder), {
    forceNewWindow: true,
  });
}

const why = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/**
 * Opens the worktree of the branch in a new window, or makes it first (next to the main working
 * tree, never inside another worktree) when there is none. Asking again opens the same folder.
 */
export async function openWorktreeOf(branch: string): Promise<void> {
  const place = await placeOfWindow();
  if (!place) {
    void vscode.window.showInformationMessage(
      "Worktrees need a clone of the repository open in this window.",
    );
    return;
  }
  let all: Worktree[];
  try {
    all = await listWorktrees(place.root);
  } catch (e) {
    void vscode.window.showErrorMessage(`The worktrees could not be read: ${why(e)}`);
    return;
  }
  const existing = findWorktree(all, branch);
  if (worktreeOpenAction(!!existing) === "open" && existing) {
    if (openFolders().some((f) => samePath(f, existing.path))) {
      void vscode.window.showInformationMessage(`${branch} is already open in this window.`);
      return;
    }
    await openFolder(existing.path);
    return;
  }
  const problem = branchProblem(branch);
  if (problem) {
    void vscode.window.showErrorMessage(problem);
    return;
  }
  const main = mainWorktreeFolder(all, place.root);
  const folder = worktreePath(main, branch);
  try {
    await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: `Creating a worktree for ${branch}…`,
      },
      async () => {
        // Never forced: git refuses a branch checked out elsewhere, and says so.
        await createWorktree(place.root, place.remote, branch, folder);
        await copyFiles(main, folder, worktreeSettings().copyFiles);
        await writeSetupMarker(folder, { runSetup: true, createdAt: new Date().toISOString() });
      },
    );
  } catch (e) {
    void vscode.window.showErrorMessage(`The worktree of ${branch} could not be made: ${why(e)}`);
    return;
  }
  await openFolder(folder);
  void vscode.window.showInformationMessage(`Opened ${branch} in a worktree at ${folder}`);
}

interface Candidate {
  worktree: Worktree;
  dirty: boolean;
}

function confirmationDetail({ worktree, dirty }: Candidate): string {
  const notes = [
    ...(dirty ? ["uncommitted changes that will be lost"] : []),
    ...(worktree.prunable ? ["folder already missing: only the git entry is removed"] : []),
  ];
  return [
    `${worktreeLabel(worktree)} (${worktree.path})${notes.length ? ` - ${notes.join(", ")}` : ""}`,
    "",
    "The branch is kept. Close its VS Code window first if it is open.",
  ].join("\n");
}

/**
 * Removes one worktree after a modal that names its uncommitted changes. The main working tree and
 * the folders open in this window are never removed; a locked worktree is skipped with a message.
 * True when it was removed (or its entry pruned).
 */
export async function removeWorktreeAt(root: string, target: Worktree): Promise<boolean> {
  const all = await listWorktrees(root);
  const current = openFolders();
  const worktree = removableWorktrees(all, current).find((w) => samePath(w.path, target.path));
  if (!worktree) {
    void vscode.window.showWarningMessage(
      `${worktreeLabel(target)} is not removed: the main working tree and the folder open in this window stay.`,
    );
    return false;
  }
  if (worktree.locked) {
    void vscode.window.showWarningMessage(
      `Skipped ${worktreeLabel(worktree)}: locked worktrees are not removed (git worktree unlock first).`,
    );
    return false;
  }
  // A folder that is gone has nothing to lose; an unreadable status counts as dirty (the safe side).
  const dirty = worktree.prunable
    ? false
    : await worktreeHasChanges(worktree.path).catch(() => true);
  const confirm = await vscode.window.showWarningMessage(
    `Remove the worktree of ${worktreeLabel(worktree)}?`,
    { modal: true, detail: confirmationDetail({ worktree, dirty }) },
    dirty ? REMOVE_LOSING_CHANGES : REMOVE,
  );
  if (!confirm) return false;
  try {
    const result = await removeWorktreeSafely(root, all, worktree, current, true);
    if (result.status === "skipped") {
      void vscode.window.showWarningMessage(
        `${worktreeLabel(worktree)} was not removed (${result.reason}).`,
      );
      return false;
    }
  } catch (e) {
    void vscode.window.showErrorMessage(
      `Could not remove the worktree of ${worktreeLabel(worktree)}: ${why(e)}`,
    );
    return false;
  }
  void vscode.window.showInformationMessage(
    `Removed the worktree of ${worktreeLabel(worktree)}. The branch is kept.`,
  );
  return true;
}

/** Removes the worktree that has the branch (the branch stays), after the usual confirmation. */
export async function removeWorktreeOf(branch: string): Promise<void> {
  const place = await placeOfWindow();
  if (!place) return;
  const worktree = findWorktree(await listWorktrees(place.root).catch(() => []), branch);
  if (!worktree) {
    void vscode.window.showInformationMessage(`${branch} has no worktree.`);
    return;
  }
  await removeWorktreeAt(place.root, worktree);
}
