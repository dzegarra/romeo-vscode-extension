// The branches one repository watches (024 FR-001, FR-014): its base branch first, then
// `ci.watchedBranches` in order. Plain data, so it is tested without VS Code.

export interface WatchedBranch {
  repository: { id: string; name: string };
  branch: string;
  isBase: boolean;
}

export interface WatchedRepository {
  id: string;
  name: string;
  /** API-GIT-1: `refs/heads/main` or `main`; absent in an empty repository. */
  defaultBranch?: string;
}

export interface WatchedBranchSettings {
  baseBranch: string;
  watchedBranches: readonly string[];
}

const headsName = (ref: string): string => ref.trim().replace(/^refs\/heads\//, "");

/** FR-001: `ci.baseBranch` when set, else the repository's default branch; none when neither. */
export function baseBranchOf(
  repository: Pick<WatchedRepository, "defaultBranch">,
  settings: Pick<WatchedBranchSettings, "baseBranch">,
): string | undefined {
  const set = headsName(settings.baseBranch);
  if (set) return set;
  const def = repository.defaultBranch ? headsName(repository.defaultBranch) : "";
  return def || undefined;
}

/** The base branch, then the listed ones in order; the base listed again and duplicates ignored. */
export function watchedBranchesOf(
  repository: WatchedRepository,
  settings: WatchedBranchSettings,
): WatchedBranch[] {
  const repo = { id: repository.id, name: repository.name };
  const base = baseBranchOf(repository, settings);
  const seen = new Set<string>();
  const out: WatchedBranch[] = [];
  if (base) {
    seen.add(base);
    out.push({ repository: repo, branch: base, isBase: true });
  }
  for (const raw of settings.watchedBranches) {
    const branch = headsName(raw);
    if (!branch || seen.has(branch)) continue;
    seen.add(branch);
    out.push({ repository: repo, branch, isBase: false });
  }
  return out;
}
