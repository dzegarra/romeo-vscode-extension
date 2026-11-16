// Where the worktree of a branch under review goes (009 story 2): next to the repository, in
// `<repo>.worktrees/<branch>`. Pure; `git worktree add` itself is in vscode/reviewUi.ts.

/** Why a branch name cannot become a folder name; undefined when it can. */
export function branchProblem(branch: string): string | undefined {
  if (branch === "" || branch.startsWith("-") || branch.startsWith("/") || branch.startsWith("\\"))
    return "This branch name cannot be used as a folder name.";
  if (branch.split(/[\\/]/).some((part) => part === ".." || part === "."))
    return "This branch name cannot be used as a folder name.";
  return undefined;
}

/** `<repo>.worktrees/<branch>`, with the separators of the repository's own path. */
export function worktreePath(repoRoot: string, branch: string): string {
  const root = repoRoot.replace(/[\\/]+$/, "");
  const sep = root.includes("\\") && !root.includes("/") ? "\\" : "/";
  return `${root}.worktrees${sep}${branch.split("/").join(sep)}`;
}
