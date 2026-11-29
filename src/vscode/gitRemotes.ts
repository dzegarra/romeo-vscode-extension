import * as vscode from "vscode";
import type { GitRemote } from "../core/connection/resolve";
import { parseRemoteUrl, type RemoteTarget } from "../core/connection/remoteUrl";

// The remotes of the first workspace folder, from the built-in git extension (001/FR-003).
// Waits until git has opened the repository and read its remotes, 30 s at most.

interface GitRepository {
  rootUri: vscode.Uri;
  state: {
    remotes: { name: string; fetchUrl?: string; pushUrl?: string }[];
    onDidChange: vscode.Event<void>;
  };
}

interface GitApi {
  state: "uninitialized" | "initialized";
  onDidChangeState: vscode.Event<"uninitialized" | "initialized">;
  repositories: GitRepository[];
  onDidOpenRepository: vscode.Event<GitRepository>;
}

interface GitExtension {
  getAPI(version: 1): GitApi;
}

const WAIT_MS = 30_000;
/** After git is initialized, how long a repository may still take to appear. */
const SETTLE_MS = 3_000;

async function gitApi(): Promise<GitApi | undefined> {
  const ext = vscode.extensions.getExtension<GitExtension>("vscode.git");
  if (!ext) return undefined;
  try {
    const exports = ext.isActive ? ext.exports : await ext.activate();
    return exports.getAPI(1);
  } catch {
    return undefined; // git disabled
  }
}

function firstFolderRepo(api: GitApi): GitRepository | undefined {
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (!folder) return undefined;
  const inside = api.repositories.filter(
    (r) =>
      folder.uri.fsPath.startsWith(r.rootUri.fsPath) ||
      r.rootUri.fsPath.startsWith(folder.uri.fsPath),
  );
  // The repository that contains the folder (the longest root), else one inside it.
  return inside.sort((a, b) => b.rootUri.fsPath.length - a.rootUri.fsPath.length)[0];
}

const toRemotes = (repo: GitRepository | undefined): GitRemote[] =>
  (repo?.state.remotes ?? []).map((r) => ({
    name: r.name,
    fetchUrl: r.fetchUrl,
    pushUrl: r.pushUrl,
  }));

export class GitRemotes implements vscode.Disposable {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChange = this.changed.event;
  private readonly disposables: vscode.Disposable[] = [this.changed];
  private api: GitApi | undefined;
  private watched = new Set<GitRepository>();

  constructor() {
    // Trust granted: the remotes count from now on.
    this.disposables.push(vscode.workspace.onDidGrantWorkspaceTrust(() => this.changed.fire()));
  }

  /** The remotes, waiting for git up to 30 s; [] when there is no git or no repository. */
  async remotes(): Promise<GitRemote[]> {
    // An untrusted folder must not choose the organization that gets the token (restricted mode).
    if (!vscode.workspace.isTrusted) return [];
    this.api ??= await gitApi();
    const api = this.api;
    if (!api) return [];
    this.watch(api);
    const start = Date.now();
    while (Date.now() - start < WAIT_MS) {
      if (api.state === "initialized") {
        const repo = firstFolderRepo(api);
        if (repo && repo.state.remotes.length > 0) return toRemotes(repo);
        // Git is ready but the folder has no repository, or one without remotes.
        if (Date.now() - start > SETTLE_MS) return toRemotes(repo);
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    return toRemotes(firstFolderRepo(api));
  }

  /**
   * The Azure Repos repositories of every repository git has open (013 R2), from their fetch and
   * push URLs, listed once. Returns what is known now (no wait); undefined when git is not ready.
   */
  async workspaceRepos(): Promise<RemoteTarget[] | undefined> {
    if (!vscode.workspace.isTrusted) return undefined;
    this.api ??= await gitApi();
    const api = this.api;
    if (!api || api.state !== "initialized") return undefined;
    const seen = new Set<string>();
    const found: RemoteTarget[] = [];
    for (const repo of api.repositories) {
      for (const r of repo.state.remotes) {
        for (const url of [r.fetchUrl, r.pushUrl]) {
          const t = url ? parseRemoteUrl(url) : undefined;
          if (!t) continue;
          const key = [t.org, t.project, t.repo].join("\n").toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          found.push(t);
        }
      }
    }
    return found;
  }

  private watch(api: GitApi): void {
    if (this.disposables.length > 1) return;
    const hook = (repo: GitRepository) => {
      if (this.watched.has(repo)) return;
      this.watched.add(repo);
      let last = JSON.stringify(toRemotes(repo));
      this.disposables.push(
        repo.state.onDidChange(() => {
          const now = JSON.stringify(toRemotes(repo));
          if (now !== last) {
            last = now;
            this.changed.fire();
          }
        }),
      );
    };
    api.repositories.forEach(hook);
    this.disposables.push(
      api.onDidOpenRepository(hook),
      api.onDidChangeState(() => this.changed.fire()),
    );
  }

  dispose(): void {
    vscode.Disposable.from(...this.disposables).dispose();
  }
}
