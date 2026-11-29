import * as vscode from "vscode";
import { worktreePath } from "../core/reviews/worktree";
import { findClone, run } from "./branchUi";
import { parsePorcelain } from "./porcelain";
import type { ReviewUi, WorktreeRepo } from "./reviewActions";

// The VS Code side of 009's write slice: the pick, the optional comment, and the worktree of a
// branch through the git of the built-in git extension. Thin by design; the flows are in
// reviewActions.ts and are tested there with fakes.

export const reviewUi: ReviewUi = {
  async pick(o) {
    const picked = await vscode.window.showQuickPick(
      o.items.map((i) => ({
        label: i.label,
        key: i.key,
        ...(i.description ? { description: i.description } : {}),
        ...(i.detail ? { detail: i.detail } : {}),
      })),
      { title: o.title, placeHolder: o.placeholder, matchOnDescription: true },
    );
    return picked?.key as never;
  },
  inputComment: (o) =>
    Promise.resolve(
      vscode.window.showInputBox({ title: o.title, prompt: o.prompt, ignoreFocusOut: true }),
    ),
  info: (message, ...buttons) =>
    Promise.resolve(vscode.window.showInformationMessage(message, ...buttons)),
  warn: async (message) => {
    await vscode.window.showWarningMessage(message);
  },
  error: async (message) => {
    await vscode.window.showErrorMessage(message);
  },
  openExternal: async (url) => {
    await vscode.env.openExternal(vscode.Uri.parse(url));
  },
};

const samePath = (a: string, b: string) =>
  a.replace(/[\\/]+$/, "").toLowerCase() === b.replace(/[\\/]+$/, "").toLowerCase();

/** The clone of `target` open in this window, as the place of a worktree; undefined when none. */
export async function openWorktreeRepo(target: {
  org: string;
  project: string;
  repo: string;
}): Promise<WorktreeRepo | undefined> {
  const found = await findClone(target);
  if (!found) return undefined;
  const { api, repo, remoteName } = found;
  const git = api.git?.path ?? "git";
  const root = repo.rootUri.fsPath;
  return {
    fetch: () => repo.fetch({ remote: remoteName }),
    root: () => root,
    async existing(branch) {
      const list = parsePorcelain(await run(git, root, ["worktree", "list", "--porcelain"]));
      return list.find((w) => w.branch === branch)?.path;
    },
    async add(branch) {
      const path = worktreePath(root, branch);
      const hasLocal = await repo.getBranch(branch).then(
        () => true,
        () => false,
      );
      // Never forced: git refuses a branch that is checked out elsewhere, and says so.
      await run(
        git,
        root,
        hasLocal
          ? ["worktree", "add", path, branch]
          : ["worktree", "add", "--track", "-b", branch, path, `${remoteName}/${branch}`],
      );
      return path;
    },
    async open(path) {
      if (samePath(path, root)) return;
      await vscode.commands.executeCommand("vscode.openFolder", vscode.Uri.file(path), {
        forceNewWindow: true,
      });
    },
  };
}
