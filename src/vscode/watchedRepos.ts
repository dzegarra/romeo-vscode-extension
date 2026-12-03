import * as vscode from "vscode";
import type { GitRepository } from "../core/answers";
import { watchedBranchesOf, type WatchedBranch } from "../core/branches/watched";
import { parseRemoteUrl } from "../core/connection/remoteUrl";
import { branchWatchSettings } from "./settings";

// The repositories 024 watches (FR-015): every workspace folder, in order, whose git remote is a
// repository of the connected organization and project; folders of one repository share one set
// (the first folder's settings win).

export interface WatchedRepo {
  repository: { id: string; name: string };
  /** The folders that hold it, in workspace order. */
  folders: vscode.WorkspaceFolder[];
  branches: WatchedBranch[];
  /** FR-016, from the first folder. */
  showBranchStatus: boolean;
}

interface FolderRemote {
  fetchUrl?: string;
  pushUrl?: string;
}

interface GitRepo {
  rootUri: vscode.Uri;
  state: { remotes: FolderRemote[] };
}

interface GitApi {
  state: "uninitialized" | "initialized";
  repositories: GitRepo[];
}

/** The remotes of the git repository that holds a folder (the longest root), else one inside it. */
async function remotesOfFolder(folder: vscode.WorkspaceFolder): Promise<FolderRemote[]> {
  const ext = vscode.extensions.getExtension<{ getAPI(v: 1): GitApi }>("vscode.git");
  if (!ext) return [];
  let api: GitApi;
  try {
    api = (ext.isActive ? ext.exports : await ext.activate()).getAPI(1);
  } catch {
    return [];
  }
  const path = folder.uri.fsPath;
  const repo = api.repositories
    .filter((r) => path.startsWith(r.rootUri.fsPath) || r.rootUri.fsPath.startsWith(path))
    .sort((a, b) => b.rootUri.fsPath.length - a.rootUri.fsPath.length)[0];
  return repo?.state.remotes ?? [];
}

export interface WatchedReposDeps {
  org: string;
  project: string;
  /** API-GIT-1: the repositories of the project (id, name, default branch). */
  repositories: readonly GitRepository[];
  folders?: readonly vscode.WorkspaceFolder[];
  remotesOf?: (folder: vscode.WorkspaceFolder) => Promise<FolderRemote[]>;
}

/** An untrusted workspace watches nothing (restricted mode). */
export async function watchedRepos(deps: WatchedReposDeps): Promise<WatchedRepo[]> {
  if (!vscode.workspace.isTrusted) return [];
  const folders = deps.folders ?? vscode.workspace.workspaceFolders ?? [];
  const remotesOf = deps.remotesOf ?? remotesOfFolder;
  const byName = new Map(deps.repositories.map((r) => [r.name.toLowerCase(), r]));
  const found = new Map<string, WatchedRepo>();
  for (const folder of folders) {
    for (const remote of await remotesOf(folder)) {
      const repo = [remote.fetchUrl, remote.pushUrl]
        .map((u) => (u ? parseRemoteUrl(u) : undefined))
        .map((t) =>
          t &&
          t.org.toLowerCase() === deps.org.toLowerCase() &&
          t.project.toLowerCase() === deps.project.toLowerCase()
            ? byName.get(t.repo.toLowerCase())
            : undefined,
        )
        .find((r) => r !== undefined);
      if (!repo) continue;
      const key = repo.id.toLowerCase();
      const known = found.get(key);
      if (known) {
        if (!known.folders.includes(folder)) known.folders.push(folder);
      } else {
        const settings = branchWatchSettings(folder);
        found.set(key, {
          repository: { id: repo.id, name: repo.name },
          folders: [folder],
          branches: watchedBranchesOf(repo, settings),
          showBranchStatus: settings.showBranchStatus,
        });
      }
      break; // one repository per folder
    }
  }
  return [...found.values()];
}
