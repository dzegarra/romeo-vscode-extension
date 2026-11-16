// Which repository is "this window's" (011 research R2): the one of the active editor's file,
// else the first workspace folder's when it has a branch (007's rule), else the first with a
// branch. Plain paths, so it is tested without VS Code.

export interface RepositoryRoot {
  root: string;
  hasBranch: boolean;
}

const norm = (p: string) =>
  p.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();

const contains = (root: string, path: string) => {
  const r = norm(root);
  const p = norm(path);
  return p === r || p.startsWith(`${r}/`);
};

/** The deepest repository whose root holds `path`, or one inside `path` when it is a folder. */
function deepestAround(
  repos: readonly RepositoryRoot[],
  path: string,
): RepositoryRoot | undefined {
  return repos
    .filter((r) => contains(r.root, path) || contains(path, r.root))
    .sort((a, b) => norm(b.root).length - norm(a.root).length)[0];
}

export function pickRepository(
  repos: readonly RepositoryRoot[],
  activeFile: string | undefined,
  firstFolder: string | undefined,
): RepositoryRoot | undefined {
  if (activeFile) {
    const hit = repos.filter((r) => contains(r.root, activeFile));
    const deepest = hit.sort(
      (a, b) => norm(b.root).length - norm(a.root).length,
    )[0];
    if (deepest) return deepest;
  }
  if (firstFolder) {
    const hit = deepestAround(repos, firstFolder);
    if (hit?.hasBranch) return hit;
  }
  return repos.find((r) => r.hasBranch);
}
