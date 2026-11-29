import { execFile } from "node:child_process";
import * as vscode from "vscode";
import { pickRepository } from "../core/branches/pickRepository";
import { parseRemoteUrl } from "../core/connection/remoteUrl";
import { parsePorcelain, type WorktreeEntry } from "./porcelain";

// This window's branch and the other worktrees of its repository (007 story 3, research R3), from
// the built-in git extension: `state.HEAD`, and `state.worktrees` where the API has it (VS Code
// 1.142, 010 research R5), else `git worktree list --porcelain` run with the extension's own git,
// at most once a minute. Read-only; no request to Azure DevOps.

export interface ApiRepository {
  rootUri: vscode.Uri;
  state: {
    HEAD?: { name?: string; type?: number };
    remotes: { name: string; fetchUrl?: string; pushUrl?: string }[];
    worktrees?: {
      path: string;
      ref: string;
      detached: boolean;
      main: boolean;
    }[];
    onDidChange: vscode.Event<void>;
  };
}

export interface ApiGit {
  state: "uninitialized" | "initialized";
  onDidChangeState: vscode.Event<"uninitialized" | "initialized">;
  repositories: ApiRepository[];
  onDidOpenRepository: vscode.Event<ApiRepository>;
  git?: { path: string };
}

/** What the window's git says, as plain data. */
export type GitWindowState =
  | { kind: "unknown" }
  | { kind: "none" }
  | {
      kind: "repository";
      /** From the Azure Repos remote; undefined for another host. */
      remote?: { org: string; project: string; repo: string };
      /** The branch checked out; undefined when HEAD is detached. */
      branch?: string;
      root: string;
      /** The other worktrees with a branch checked out (not detached, not this one). */
      worktrees: { branch: string; path: string }[];
    };

/** HEAD's type in the git API (`RefType.Head`). */
const REF_HEAD = 0;
const PORCELAIN_EVERY_MS = 60_000;

export async function gitApi(): Promise<ApiGit | undefined> {
  const ext = vscode.extensions.getExtension<{ getAPI(v: 1): ApiGit }>("vscode.git");
  if (!ext) return undefined;
  try {
    return (ext.isActive ? ext.exports : await ext.activate()).getAPI(1);
  } catch {
    return undefined; // git disabled
  }
}

export function folderRepository(api: ApiGit): ApiRepository | undefined {
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (!folder) return undefined;
  return api.repositories
    .filter(
      (r) =>
        folder.uri.fsPath.startsWith(r.rootUri.fsPath) ||
        r.rootUri.fsPath.startsWith(folder.uri.fsPath),
    )
    .sort((a, b) => b.rootUri.fsPath.length - a.rootUri.fsPath.length)[0];
}

/** This window's repository: the active editor's, else the first folder's, else the first with a branch (011 R2). */
export function windowRepository(api: ApiGit): ApiRepository | undefined {
  const byRoot = new Map(api.repositories.map((r) => [r.rootUri.fsPath, r]));
  const picked = pickRepository(
    api.repositories.map((r) => ({
      root: r.rootUri.fsPath,
      hasBranch: r.state.HEAD?.type === REF_HEAD && !!r.state.HEAD.name,
    })),
    vscode.window.activeTextEditor?.document.uri.fsPath,
    vscode.workspace.workspaceFolders?.[0]?.uri.fsPath,
  );
  return picked && byRoot.get(picked.root);
}

const samePath = (a: string, b: string) =>
  a.replace(/[\\/]+$/, "").toLowerCase() === b.replace(/[\\/]+$/, "").toLowerCase();

export class GitState implements vscode.Disposable {
  private readonly changed = new vscode.EventEmitter<GitWindowState>();
  readonly onDidChange = this.changed.event;
  private readonly disposables: vscode.Disposable[] = [this.changed];
  private readonly watched = new Set<ApiRepository>();
  private api: ApiGit | undefined;
  private current: GitWindowState = { kind: "unknown" };
  private porcelain: { root: string; at: number; entries: WorktreeEntry[] } | undefined;
  private started = false;

  get state(): GitWindowState {
    return this.current;
  }

  /** Starts watching git (once); the state then follows HEAD and repository changes. */
  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    this.api = await gitApi();
    if (!this.api) {
      this.set({ kind: "none" });
      return;
    }
    const api = this.api;
    const hook = (repo: ApiRepository) => {
      if (this.watched.has(repo)) return;
      this.watched.add(repo);
      this.disposables.push(repo.state.onDidChange(() => void this.read()));
    };
    api.repositories.forEach(hook);
    this.disposables.push(
      api.onDidOpenRepository((r) => {
        hook(r);
        void this.read();
      }),
      api.onDidChangeState(() => void this.read()),
      vscode.workspace.onDidChangeWorkspaceFolders(() => void this.read()),
      vscode.workspace.onDidGrantWorkspaceTrust(() => void this.read()),
      vscode.window.onDidChangeActiveTextEditor(() => void this.read()),
    );
    await this.read();
  }

  /** Reads the state again (a refresh of the sidebar calls it; the porcelain fallback is throttled). */
  async read(): Promise<GitWindowState> {
    const api = this.api;
    if (!api || api.state !== "initialized") return this.current;
    // Untrusted folder: its remotes and worktrees are not read and no git command runs.
    if (!vscode.workspace.isTrusted) {
      this.set({ kind: "none" });
      return this.current;
    }
    const repo = windowRepository(api);
    if (!repo) {
      this.set({ kind: "none" });
      return this.current;
    }
    const root = repo.rootUri.fsPath;
    const head = repo.state.HEAD;
    const branch = head?.type === REF_HEAD && head.name ? head.name : undefined;
    const remote = repo.state.remotes
      .map((r) => r.fetchUrl ?? r.pushUrl)
      .map((u) => (u ? parseRemoteUrl(u) : undefined))
      .find((t) => t !== undefined);
    const worktrees = (await this.worktrees(api, repo)).filter(
      (w): w is { branch: string; path: string } =>
        w.branch !== undefined && !samePath(w.path, root),
    );
    this.set({
      kind: "repository",
      ...(remote ? { remote } : {}),
      ...(branch ? { branch } : {}),
      root,
      worktrees,
    });
    return this.current;
  }

  private async worktrees(api: ApiGit, repo: ApiRepository): Promise<WorktreeEntry[]> {
    const fromApi = repo.state.worktrees;
    if (Array.isArray(fromApi))
      return fromApi.map((w) =>
        !w.detached && w.ref.startsWith("refs/heads/")
          ? { path: w.path, branch: w.ref.slice("refs/heads/".length) }
          : { path: w.path },
      );
    const root = repo.rootUri.fsPath;
    const cached = this.porcelain;
    if (cached && cached.root === root && Date.now() - cached.at < PORCELAIN_EVERY_MS)
      return cached.entries;
    const git = api.git?.path ?? "git";
    const entries = await new Promise<WorktreeEntry[]>((resolve) =>
      execFile(
        git,
        ["worktree", "list", "--porcelain"],
        { cwd: root, timeout: 10_000 },
        (err, out) => resolve(err ? [] : parsePorcelain(out)),
      ),
    );
    this.porcelain = { root, at: Date.now(), entries };
    return entries;
  }

  private set(next: GitWindowState): void {
    if (JSON.stringify(next) === JSON.stringify(this.current)) return;
    this.current = next;
    this.changed.fire(next);
  }

  dispose(): void {
    vscode.Disposable.from(...this.disposables).dispose();
  }
}
