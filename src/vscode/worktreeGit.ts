import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { copyFile, readdir, readFile, rm, rmdir, stat, writeFile } from "node:fs/promises";
import * as path from "node:path";
import { parseBranchFacts, type BranchFacts } from "../core/worktrees/hygiene";
import {
  emptyParentCandidates,
  globBase,
  matchGlobs,
  parseSetupMarker,
  parseWorktreeList,
  removalBlocker,
  safeGlob,
  serializeSetupMarker,
  SETUP_MARKER_FILE,
  worktreesRoot,
  type SetupMarker,
  type Worktree,
} from "../core/worktrees/worktrees";

// Git commands for worktrees (026), run with the git CLI and no shell. The one place that makes,
// lists and removes worktrees: 009's review flow (reviewUi.ts) calls it too.

const MAX_BUFFER = 16 * 1024 * 1024;

let gitBinary = "git";

/** The git the built-in git extension reports; "git" until it is known. */
export function setGitPath(binary: string | undefined): void {
  if (binary) gitBinary = binary;
}

/** Runs git in `cwd` and returns its output. The error carries what git printed. */
export function git(cwd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      gitBinary,
      args,
      { cwd, maxBuffer: MAX_BUFFER, windowsHide: true },
      (error, stdout, stderr) => {
        if (!error) return resolve(stdout);
        const output = (stderr || stdout || error.message).trim();
        reject(new Error(`git ${args.join(" ")} failed in ${cwd}: ${output}`));
      },
    );
  });
}

export async function listWorktrees(cwd: string): Promise<Worktree[]> {
  return parseWorktreeList(await git(cwd, ["worktree", "list", "--porcelain"]));
}

/** Upstream tracking and last commit date of every local branch, with one git call (no fetch). */
export async function readBranchFacts(cwd: string): Promise<Map<string, BranchFacts>> {
  return parseBranchFacts(
    await git(cwd, [
      "for-each-ref",
      "--format=%(refname:short)%09%(upstream:track)%09%(committerdate:unix)",
      "refs/heads",
    ]),
  );
}

async function refExists(cwd: string, ref: string): Promise<boolean> {
  try {
    await git(cwd, ["show-ref", "--verify", "--quiet", ref]);
    return true;
  } catch {
    return false;
  }
}

export interface CreatedWorktree {
  path: string;
  /** "local": the local branch existed; "tracking": a local branch was made from the remote one. */
  source: "local" | "tracking";
}

/**
 * Creates the worktree of a branch. The branch is fetched from the remote first (a failed fetch is only fatal when
 * there is no local branch). With a local branch it is checked out in the worktree; otherwise a local branch
 * tracking the remote one is created. Never forced: git refuses a branch checked out elsewhere, and says so.
 */
export async function createWorktree(
  cwd: string,
  remote: string,
  branch: string,
  target: string,
): Promise<CreatedWorktree> {
  let fetchError: Error | undefined;
  try {
    await git(cwd, ["fetch", remote, `+refs/heads/${branch}:refs/remotes/${remote}/${branch}`]);
  } catch (error) {
    fetchError = error as Error;
  }
  return addWorktree(cwd, remote, branch, target, fetchError);
}

/** The same without the fetch, for a caller that fetched already (009's review flow). */
export async function addWorktree(
  cwd: string,
  remote: string,
  branch: string,
  target: string,
  fetchError?: Error,
): Promise<CreatedWorktree> {
  if (await refExists(cwd, `refs/heads/${branch}`)) {
    await git(cwd, ["worktree", "add", target, branch]);
    return { path: target, source: "local" };
  }
  if (!(await refExists(cwd, `refs/remotes/${remote}/${branch}`))) {
    throw new Error(
      fetchError
        ? `The branch ${branch} is not available locally and could not be fetched from ${remote}: ${fetchError.message}`
        : `The branch ${branch} does not exist locally or in ${remote}.`,
    );
  }
  await git(cwd, ["worktree", "add", "--track", "-b", branch, target, `${remote}/${branch}`]);
  return { path: target, source: "tracking" };
}

async function exists(file: string): Promise<boolean> {
  try {
    await stat(file);
    return true;
  } catch {
    return false;
  }
}

const SKIPPED_FOLDERS = new Set([".git", "node_modules"]);

/** Relative paths ("/") of the files under `folder`, `depth` levels down at most; never inside .git or node_modules. */
async function filesUnder(root: string, folder: string, depth: number): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(path.join(root, folder), { withFileTypes: true });
  } catch {
    return [];
  }
  const found: string[] = [];
  for (const entry of entries) {
    const relative = folder ? `${folder}/${entry.name}` : entry.name;
    if (entry.isFile()) found.push(relative);
    else if (entry.isDirectory() && depth > 1 && !SKIPPED_FOLDERS.has(entry.name))
      found.push(...(await filesUnder(root, relative, depth - 1)));
  }
  return found;
}

/**
 * Copies the files that the globs (relative to the main folder) match to the same place in the worktree. Only the
 * ones whose destination folder exists (the branch has that folder) and whose destination file does not: nothing is
 * overwritten. Globs that leave the main folder are ignored. Returns the relative paths copied.
 */
export async function copyFiles(
  mainFolder: string,
  worktreeRoot: string,
  globs: string[],
): Promise<string[]> {
  const safe = globs.filter(safeGlob);
  const candidates = new Set<string>();
  for (const glob of safe) {
    const depth = glob.includes("**") ? Number.POSITIVE_INFINITY : glob.split("/").length;
    const base = globBase(glob);
    for (const file of await filesUnder(
      mainFolder,
      base,
      depth - (base ? base.split("/").length : 0),
    ))
      candidates.add(file);
  }
  const copied: string[] = [];
  for (const relative of matchGlobs(safe, [...candidates])) {
    const source = path.join(mainFolder, relative);
    const destination = path.join(worktreeRoot, relative);
    if (!(await exists(path.dirname(destination)))) continue;
    try {
      await copyFile(source, destination, constants.COPYFILE_EXCL);
      copied.push(relative);
    } catch {
      // The destination exists: never overwritten
    }
  }
  return copied;
}

/** Private git directory of a working directory: for a worktree, <repository>/.git/worktrees/<name>. */
async function gitDirectory(folder: string): Promise<string> {
  return (await git(folder, ["rev-parse", "--absolute-git-dir"])).trim();
}

/** Asks the window that opens the worktree to run the setup. Written inside the git directory: never in the working tree. */
export async function writeSetupMarker(worktreeRoot: string, marker: SetupMarker): Promise<string> {
  const file = path.join(await gitDirectory(worktreeRoot), SETUP_MARKER_FILE);
  await writeFile(file, serializeSetupMarker(marker), "utf8");
  return file;
}

/**
 * Asks the window that opens the worktree to open Details panels, keeping a pending setup (the marker of a worktree
 * just created). Fails silently: the panels are a convenience.
 */
export async function addDetailsToSetupMarker(worktreeRoot: string, ids: number[]): Promise<void> {
  try {
    const file = path.join(await gitDirectory(worktreeRoot), SETUP_MARKER_FILE);
    const existing = await readFile(file, "utf8").then(parseSetupMarker, () => undefined);
    const marker = {
      runSetup: existing?.runSetup ?? false,
      createdAt: new Date().toISOString(),
      openDetails: ids,
    };
    await writeFile(file, serializeSetupMarker(marker), "utf8");
  } catch {
    // Without the marker the panels are simply not opened
  }
}

/** Reads and deletes the marker of a folder, so the setup runs once. Undefined when there is none (or not a git folder). */
export async function takeSetupMarker(folder: string): Promise<SetupMarker | undefined> {
  let file: string;
  try {
    file = path.join(await gitDirectory(folder), SETUP_MARKER_FILE);
  } catch {
    return undefined;
  }
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch {
    return undefined;
  }
  await rm(file, { force: true });
  return parseSetupMarker(text);
}

export async function worktreeHasChanges(worktreeRoot: string): Promise<boolean> {
  return (await git(worktreeRoot, ["status", "--porcelain"])).trim().length > 0;
}

/**
 * The same, for background checks: `--no-optional-locks` keeps git from refreshing the index, so it never takes the
 * index.lock that a commit in the worktree's own window may need at that moment.
 */
export async function worktreeHasChangesInBackground(worktreeRoot: string): Promise<boolean> {
  return (
    (await git(worktreeRoot, ["--no-optional-locks", "status", "--porcelain"])).trim().length > 0
  );
}

/** Removes the worktree; without `force` git refuses when it has uncommitted changes. */
export async function removeWorktree(cwd: string, target: string, force = false): Promise<void> {
  await git(cwd, ["worktree", "remove", ...(force ? ["--force"] : []), target]);
}

/** Removes the entries of the worktrees whose folder is gone. */
export async function pruneWorktrees(cwd: string): Promise<void> {
  await git(cwd, ["worktree", "prune"]);
}

/**
 * Removes the empty folders that a removed worktree leaves between it and `root` (deepest first). A folder with
 * anything inside (another worktree) stops the cleanup. `root` itself is never removed. Returns the folders removed.
 */
export async function removeEmptyParents(worktreeFolder: string, root: string): Promise<string[]> {
  const removed: string[] = [];
  for (const folder of emptyParentCandidates(worktreeFolder, root)) {
    try {
      // rmdir refuses a folder that is not empty: nothing else is ever deleted
      await rmdir(folder);
      removed.push(folder);
    } catch {
      break;
    }
  }
  return removed;
}

export type RemovalResult =
  | { status: "removed"; forced: boolean; foldersRemoved: string[] }
  | { status: "pruned" }
  | { status: "skipped"; reason: "main" | "current" | "bare" | "locked" };

/**
 * Removes one worktree (never the main one nor a folder open in this window, never a locked one): `git worktree
 * prune` when its folder is gone, `git worktree remove` otherwise (`--force` when it has uncommitted changes and
 * `discardChanges`), then the empty parent folders. The branch is not touched.
 */
export async function removeWorktreeSafely(
  cwd: string,
  worktrees: Worktree[],
  target: Worktree,
  currentFolders: string[],
  discardChanges: boolean,
): Promise<RemovalResult> {
  const blocker = removalBlocker(worktrees, target, currentFolders);
  if (blocker) return { status: "skipped", reason: blocker };
  if (target.locked) return { status: "skipped", reason: "locked" };
  if (target.prunable) {
    await pruneWorktrees(cwd);
    return { status: "pruned" };
  }
  const forced = discardChanges && (await worktreeHasChanges(target.path));
  await removeWorktree(cwd, target.path, forced);
  const foldersRemoved = await removeEmptyParents(target.path, worktreesRoot(worktrees[0]!.path));
  return { status: "removed", forced, foldersRemoved };
}
