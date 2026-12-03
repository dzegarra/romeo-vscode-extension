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
import { worktreePickEntries } from "../core/worktrees/rows";
import { folderRepository, gitApi } from "../vscode/gitState";
import type { WorktreeTracker } from "../vscode/worktreeTracker";
import { worktreeSettings } from "../vscode/settings";
import { recordWorktreeOrigin, type NewWorktreeOrigin } from "../vscode/worktreeOrigins";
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
export async function openWorktreeOf(
  branch: string,
  origin?: Pick<NewWorktreeOrigin, "kind" | "id">,
): Promise<void> {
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
  // What the worktree is for, when the caller knows it (the tracker classifies it by that).
  if (origin) recordWorktreeOrigin({ path: folder, branch, ...origin });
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

function manyConfirmationDetail(candidates: Candidate[]): string {
  const lines = candidates.map(({ worktree, dirty }) => {
    const notes = [
      ...(dirty ? ["uncommitted changes that will be lost"] : []),
      ...(worktree.prunable ? ["folder already missing: only the git entry is removed"] : []),
    ];
    return `- ${worktreeLabel(worktree)} (${worktree.path})${notes.length ? ` - ${notes.join(", ")}` : ""}`;
  });
  return [
    ...lines,
    "",
    "The branches are kept. Close their VS Code windows first if they are open.",
    ...(candidates.some((c) => c.dirty)
      ? ["", "Worktrees with uncommitted changes are removed anyway."]
      : []),
  ].join("\n");
}

/**
 * Removes the worktrees after one modal that lists them and names their uncommitted changes. The main
 * working tree and the folders open in this window are never removed; locked ones are skipped.
 */
export async function removeWorktrees(root: string, targets: Worktree[]): Promise<void> {
  const all = await listWorktrees(root);
  const current = openFolders();
  const removable = removableWorktrees(all, current);
  const selected = targets
    .map((t) => removable.find((w) => samePath(w.path, t.path)))
    .filter((w): w is Worktree => !!w);
  const refused = targets.length - selected.length;
  if (refused) {
    void vscode.window.showWarningMessage(
      `${String(refused)} worktree${refused === 1 ? " is" : "s are"} not removed: the main working tree and the folder open in this window stay.`,
    );
  }
  const locked = selected.filter((w) => w.locked);
  const unlocked = selected.filter((w) => !w.locked);
  if (locked.length) {
    void vscode.window.showWarningMessage(
      `Skipped ${locked.map(worktreeLabel).join(", ")}: locked worktrees are not removed (git worktree unlock first).`,
    );
  }
  const first = unlocked.at(0);
  if (!first) return;
  const candidates: Candidate[] = await Promise.all(
    unlocked.map(async (worktree) => ({
      worktree,
      // A folder that is gone has nothing to lose; an unreadable status counts as dirty.
      dirty: worktree.prunable ? false : await worktreeHasChanges(worktree.path).catch(() => true),
    })),
  );
  const dirty = candidates.some((c) => c.dirty);
  const confirm = await vscode.window.showWarningMessage(
    candidates.length === 1
      ? `Remove the worktree of ${worktreeLabel(first)}?`
      : `Remove ${String(candidates.length)} worktrees?`,
    { modal: true, detail: manyConfirmationDetail(candidates) },
    dirty ? REMOVE_LOSING_CHANGES : REMOVE,
  );
  if (!confirm) return;
  const done: string[] = [];
  const failures: string[] = [];
  await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: "Removing worktrees…" },
    async () => {
      for (const { worktree } of candidates) {
        try {
          const result = await removeWorktreeSafely(root, all, worktree, current, true);
          if (result.status === "skipped")
            failures.push(`${worktreeLabel(worktree)}: skipped (${result.reason})`);
          else done.push(worktreeLabel(worktree));
        } catch (e) {
          failures.push(`${worktreeLabel(worktree)}: ${why(e)}`);
        }
      }
    },
  );
  if (done.length) {
    void vscode.window.showInformationMessage(
      done.length === 1
        ? `Removed the worktree of ${done.join("")}. The branch is kept.`
        : `Removed ${String(done.length)} worktrees: ${done.join(", ")}. The branches are kept.`,
    );
  }
  if (failures.length)
    void vscode.window.showErrorMessage(`Could not remove: ${failures.join(" | ")}`);
}

/**
 * Remove Worktrees… (every worktree except the main one and this window's) and Clean Up Worktrees…
 * (only the stale and idle ones). The stale ones come first and are pre-selected; each says why.
 */
export async function removeWorktreesCommand(
  tracker: WorktreeTracker,
  cleanupOnly = false,
): Promise<void> {
  const place = await placeOfWindow();
  if (!place) {
    void vscode.window.showInformationMessage(
      "Worktrees need a clone of the repository open in this window.",
    );
    return;
  }
  // Fresh git state: the uncommitted changes shown must be the current ones
  await tracker.refresh();
  const all = await listWorktrees(place.root).catch(() => [] as Worktree[]);
  const entries = worktreePickEntries(
    tracker.list(),
    mainWorktreeFolder(all, place.root),
    cleanupOnly,
  );
  if (!entries.length) {
    void vscode.window.showInformationMessage(
      cleanupOnly ? "No worktree needs cleaning up." : "There are no other worktrees to remove.",
    );
    return;
  }
  const items = entries.map((entry) =>
    "separator" in entry
      ? { label: entry.separator, kind: vscode.QuickPickItemKind.Separator }
      : entry,
  );
  const picked = await vscode.window.showQuickPick(items, {
    title: cleanupOnly ? "Clean up worktrees" : "Remove worktrees",
    placeHolder: "Select the worktrees to remove (the branches are kept)",
    canPickMany: true,
    ignoreFocusOut: true,
  });
  const paths = (picked ?? []).flatMap((item) => ("path" in item ? [item.path] : []));
  const targets = all.filter((w) => paths.some((p) => samePath(p, w.path)));
  if (targets.length) {
    await removeWorktrees(place.root, targets);
    await tracker.refresh();
  }
}

/** Open Worktree of a row of the view: the folder in a new window. */
export async function openWorktreeFolder(folder: string): Promise<void> {
  if (openFolders().some((f) => samePath(f, folder))) return;
  await openFolder(folder);
}

/** Remove Worktree of a row of the view or of the notification (a folder). */
export async function removeWorktreeFolder(
  tracker: WorktreeTracker,
  folder: string,
): Promise<void> {
  const place = await placeOfWindow();
  if (!place) return;
  const worktree = (await listWorktrees(place.root).catch(() => [])).find((w) =>
    samePath(w.path, folder),
  );
  if (!worktree) {
    void vscode.window.showWarningMessage(`${folder} is no longer a worktree of this repository.`);
    return;
  }
  if (await removeWorktreeAt(place.root, worktree)) await tracker.refresh();
}
