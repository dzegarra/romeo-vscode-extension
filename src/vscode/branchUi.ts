import { execFile } from "node:child_process";
import * as vscode from "vscode";
import { pickerEntries } from "../core/branches/workspace";
import { parseRemoteUrl } from "../core/connection/remoteUrl";
import type { BranchUi, LocalRepo, Validation } from "./branchActions";
import { namingUi } from "./namingUi";
import type { PushRepo } from "./pullRequestActions";
import {
  folderRepository,
  gitApi,
  windowRepository,
  type ApiGit,
  type ApiRepository,
} from "./gitState";
import type { SyncDeps, SyncRepo } from "./syncBranch";
import { findWorktree, removalBlocker, samePath } from "../core/worktrees/worktrees";
import { listWorktrees, removeWorktreeSafely, setGitPath, worktreeHasChanges } from "./worktreeGit";

const openFolders = (): string[] =>
  (vscode.workspace.workspaceFolders ?? []).map((f) => f.uri.fsPath);

// The VS Code side of 007's write slice: the input box with its Change base… button, quick picks,
// modals, and the clone of this window through the built-in git extension. Thin by design; the
// flows are in branchActions.ts and are tested there with fakes.

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export const branchUi: BranchUi = {
  ...namingUi,
  inputBranchName(o) {
    return new Promise((resolve) => {
      const box = vscode.window.createInputBox();
      box.title = o.title();
      box.value = o.value;
      box.prompt = "Branch name";
      box.ignoreFocusOut = true;
      box.buttons = [{ iconPath: new vscode.ThemeIcon("git-branch"), tooltip: "Change base…" }];
      let changingBase = false;
      let done = false;
      const finish = (value: string | undefined) => {
        if (done) return;
        done = true;
        resolve(value);
        box.dispose();
      };
      const show = (v: Validation | undefined) => {
        box.validationMessage = v
          ? {
              message: v.message,
              severity:
                v.severity === "error"
                  ? vscode.InputBoxValidationSeverity.Error
                  : v.severity === "warning"
                    ? vscode.InputBoxValidationSeverity.Warning
                    : vscode.InputBoxValidationSeverity.Info,
            }
          : undefined;
      };
      show(o.validate(box.value));
      box.onDidChangeValue((v) => show(o.validate(v)));
      box.onDidAccept(() => {
        const v = o.validate(box.value);
        if (v?.severity === "error") return show(v);
        finish(box.value);
      });
      box.onDidTriggerButton(async () => {
        changingBase = true;
        box.hide();
        await o.changeBase();
        box.title = o.title();
        changingBase = false;
        box.show();
      });
      box.onDidHide(() => {
        if (!changingBase) finish(undefined);
      });
      box.show();
    });
  },

  async pickWorkItem(items) {
    const picked = await vscode.window.showQuickPick(
      items.map((i) => ({ label: `#${i.id} ${i.title}`, description: i.type, id: i.id })),
      { title: "Create a branch for…", matchOnDescription: true, placeHolder: "Work item" },
    );
    return picked?.id;
  },

  pickRepository(repos) {
    const entries = pickerEntries(repos);
    type Row = vscode.QuickPickItem & { repoIndex?: number };
    const rows: Row[] = entries.map((e) =>
      e.kind === "separator"
        ? { label: e.label, kind: vscode.QuickPickItemKind.Separator }
        : {
            label: e.label,
            ...(e.description ? { description: e.description } : {}),
            ...(e.repoIndex !== undefined ? { repoIndex: e.repoIndex } : {}),
          },
    );
    const pre = repos.findIndex((r) => r.preselected);
    const active = rows.find((r) => pre >= 0 && r.repoIndex === pre);
    return new Promise((resolve) => {
      const pick = vscode.window.createQuickPick<Row>();
      pick.title = "Repository";
      pick.placeholder = "Where is the branch created?";
      pick.items = rows;
      if (active) pick.activeItems = [active];
      let done = false;
      const finish = (repo: (typeof repos)[number] | undefined) => {
        if (done) return;
        done = true;
        resolve(repo);
        pick.dispose();
      };
      pick.onDidAccept(() => {
        const i = pick.selectedItems[0]?.repoIndex;
        finish(i === undefined ? undefined : repos[i]);
      });
      pick.onDidHide(() => finish(undefined));
      pick.show();
    });
  },

  async pickBranch(names, current) {
    const picked = await vscode.window.showQuickPick(
      [...names]
        .sort((a, b) => a.localeCompare(b))
        .map((n) => ({ label: n, description: n === current ? "current base" : "" })),
      { title: "Base branch", placeHolder: "The new branch starts at the head of…" },
    );
    return picked?.label;
  },

  async pickMany(items) {
    const picked = await vscode.window.showQuickPick(
      items.map((i) => ({ label: i.label, description: i.description, key: i.key })),
      {
        title: "Delete branches of your finished pull requests",
        canPickMany: true,
        placeHolder: "Select the branches to delete",
      },
    );
    return (picked ?? []).map((p) => p.key);
  },

  modal: ({ message, detail, buttons }) =>
    Promise.resolve(
      vscode.window.showWarningMessage(
        message,
        { modal: true, ...(detail ? { detail } : {}) },
        ...buttons,
      ),
    ),
  info: (message, ...buttons) =>
    Promise.resolve(vscode.window.showInformationMessage(message, ...buttons)),
  warn: async (message) => {
    await vscode.window.showWarningMessage(message);
  },
  error: async (message) => {
    await vscode.window.showErrorMessage(message);
  },
};

interface FullRepository extends ApiRepository {
  state: ApiRepository["state"] & {
    workingTreeChanges: unknown[];
    indexChanges: unknown[];
    mergeChanges: unknown[];
    HEAD?: { upstream?: { remote: string } };
  };
  pull(): Promise<void>;
  fetch(options?: { remote?: string }): Promise<void>;
  checkout(treeish: string): Promise<void>;
  createBranch(name: string, checkout: boolean, ref?: string): Promise<void>;
  getBranch(name: string): Promise<unknown>;
  deleteBranch(name: string, force?: boolean): Promise<void>;
  push(remoteName?: string, branch?: string, setUpstream?: boolean): Promise<void>;
}

export function run(git: string, cwd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) =>
    execFile(git, args, { cwd, timeout: 60_000 }, (err, out, stderr) =>
      err ? reject(new Error(stderr.trim() || err.message)) : resolve(out),
    ),
  );
}

function wrap(api: ApiGit, repo: FullRepository, remoteName: string): LocalRepo {
  const head = () => repo.state.HEAD;
  return {
    currentBranch: () => (head()?.type === 0 ? head()?.name : undefined),
    // Untracked files are left out: a switch carries them along and never overwrites them silently.
    hasChanges: () =>
      repo.state.workingTreeChanges.length +
        repo.state.indexChanges.length +
        repo.state.mergeChanges.length >
      0,
    fetch: () => repo.fetch({ remote: remoteName }),
    hasLocalBranch: async (name) => {
      try {
        await repo.getBranch(name);
        return true;
      } catch {
        return false;
      }
    },
    checkout: async (name) => {
      const local = await repo.getBranch(name).then(
        () => true,
        () => false,
      );
      // No local branch yet: make one from the remote branch. Never a forced switch.
      if (local) await repo.checkout(name);
      else await repo.createBranch(name, true, `${remoteName}/${name}`);
    },
    stash: async () => {
      await run(api.git?.path ?? "git", repo.rootUri.fsPath, [
        "stash",
        "push",
        "--include-untracked",
        "-m",
        "Romeo: before switching branch",
      ]);
    },
    deleteBranch: (name) => repo.deleteBranch(name, false),
    // 026: the worktree of a branch (never the main one nor a folder open in this window).
    worktreeOf: async (name) => {
      setGitPath(api.git?.path);
      const root = repo.rootUri.fsPath;
      const all = await listWorktrees(root);
      const wt = findWorktree(all, name);
      if (!wt || removalBlocker(all, wt, openFolders())) return undefined;
      const dirty = await worktreeHasChanges(wt.path).catch(() => true);
      return { path: wt.path, dirty, locked: wt.locked === true };
    },
    removeWorktree: async (target, discardChanges) => {
      setGitPath(api.git?.path);
      const root = repo.rootUri.fsPath;
      const all = await listWorktrees(root);
      const wt = all.find((w) => samePath(w.path, target));
      if (!wt) return;
      const r = await removeWorktreeSafely(root, all, wt, openFolders(), discardChanges);
      if (r.status === "skipped") throw new Error(`skipped (${r.reason})`);
    },
  };
}

export async function findClone(target: {
  org: string;
  project: string;
  repo: string;
}): Promise<{ api: ApiGit; repo: FullRepository; remoteName: string } | undefined> {
  if (!vscode.workspace.isTrusted) return undefined; // no git command in an untrusted folder
  const api = await gitApi();
  if (!api || api.state !== "initialized") return undefined;
  const repo = folderRepository(api) as FullRepository | undefined;
  if (!repo) return undefined;
  for (const r of repo.state.remotes) {
    const t = parseRemoteUrl(r.fetchUrl ?? r.pushUrl ?? "");
    if (
      t &&
      same(t.org, target.org) &&
      same(t.project, target.project) &&
      same(t.repo, target.repo)
    )
      return { api, repo, remoteName: r.name };
  }
  return undefined;
}

/** The clone of `target` open in this window, through the git extension; undefined when none. */
export async function openLocalRepo(target: {
  org: string;
  project: string;
  repo: string;
}): Promise<LocalRepo | undefined> {
  const found = await findClone(target);
  return found ? wrap(found.api, found.repo, found.remoteName) : undefined;
}

/** The same clone, for pushing a branch the server does not have (008 story 2). */
export async function openPushRepo(target: {
  org: string;
  project: string;
  repo: string;
}): Promise<PushRepo | undefined> {
  const found = await findClone(target);
  return found ? { push: (branch) => found.repo.push(found.remoteName, branch, true) } : undefined;
}

/** The clone of this window for Pull latest changes and Rebase (017 US4); none when git is not ready. */
async function windowSyncRepo(): Promise<SyncRepo | undefined> {
  if (!vscode.workspace.isTrusted) return undefined;
  const api = await gitApi();
  if (!api || api.state !== "initialized") return undefined;
  const repo = windowRepository(api) as FullRepository | undefined;
  if (!repo) return undefined;
  const cwd = repo.rootUri.fsPath;
  const git = api.git?.path ?? "git";
  const head = () => repo.state.HEAD;
  return {
    currentBranch: () => (head()?.type === 0 ? head()?.name : undefined),
    hasChanges: () =>
      repo.state.workingTreeChanges.length +
        repo.state.indexChanges.length +
        repo.state.mergeChanges.length >
      0,
    remote: () => head()?.upstream?.remote ?? "origin",
    pull: () => repo.pull(),
    fetch: async (remote, branch) => {
      await run(git, cwd, ["fetch", remote, branch]);
    },
    rebase: async (onto) => {
      await run(git, cwd, ["rebase", onto]);
    },
  };
}

export const syncDeps: SyncDeps = {
  repo: windowSyncRepo,
  ui: {
    progress: (title, task) =>
      Promise.resolve(
        vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title }, task),
      ),
    info: (message) => void vscode.window.showInformationMessage(message),
    modal: async (message, detail) => {
      await vscode.window.showWarningMessage(message, { modal: true, detail });
    },
  },
};
