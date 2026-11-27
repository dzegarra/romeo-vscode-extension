// Which repositories are "in the workspace" (013 research R2): the ones the git extension has
// open, parsed from their remotes. Pure: the remotes are read elsewhere.

export interface WorkspaceTarget {
  org: string;
  project: string;
  repo: string;
}

const eq = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** True when a remote of an open repository points at `repo`; undefined when that is unknown. */
export function inWorkspace(
  repo: { org: string; project: string; name: string },
  targets: readonly WorkspaceTarget[] | undefined,
): boolean | undefined {
  if (!targets) return undefined;
  return targets.some(
    (t) => eq(t.org, repo.org) && eq(t.project, repo.project) && eq(t.repo, repo.name),
  );
}

export type PickerRepo<R> = R & {
  inWorkspace: boolean | undefined;
  preselected: boolean;
  /** The repository of this window (board 4: "this window"). */
  isWindow: boolean;
};

/**
 * The picker's order (013 R3): workspace repositories first (the window's, else the first, is
 * `preselected`), then the others; input order kept inside each group, each repository once.
 * `scope` is the project the repositories belong to.
 */
export function orderForPicker<R extends { name: string }>(
  repos: readonly R[],
  scope: { org: string; project: string },
  targets: readonly WorkspaceTarget[] | undefined,
  windowRepo: WorkspaceTarget | undefined,
): PickerRepo<R>[] {
  const seen = new Set<string>();
  const marked: PickerRepo<R>[] = [];
  for (const r of repos) {
    const key = r.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    marked.push({
      ...r,
      inWorkspace: inWorkspace({ ...scope, name: r.name }, targets),
      preselected: false,
      isWindow: false,
    });
  }
  const mine =
    windowRepo && eq(windowRepo.org, scope.org) && eq(windowRepo.project, scope.project)
      ? marked.find((r) => eq(r.name, windowRepo.repo))
      : undefined;
  if (mine) mine.isWindow = true;
  const inside = marked.filter((r) => r !== mine && r.inWorkspace === true);
  const others = marked.filter((r) => r !== mine && r.inWorkspace !== true);
  const ordered = mine ? [mine, ...inside, ...others] : [...inside, ...others];
  const first = ordered[0];
  if (first && (mine || first.inWorkspace === true)) first.preselected = true;
  return ordered;
}

export interface PickerEntry {
  kind: "separator" | "item";
  label: string;
  description?: string;
  /** Index into the repositories given, for an item. */
  repoIndex?: number;
}

/**
 * The quick pick's rows (013 R3, board 4): a separator before the workspace group and one before
 * the others, `$(repo)` / `$(warning)` signs, "this window" on the window's repository.
 * When no repository's membership is known, a plain list.
 */
export function pickerEntries(
  repos: readonly { name: string; inWorkspace?: boolean | undefined; isWindow?: boolean }[],
): PickerEntry[] {
  if (repos.every((r) => r.inWorkspace === undefined)) {
    return repos.map((r, repoIndex) => ({ kind: "item", label: r.name, repoIndex }));
  }
  const out: PickerEntry[] = [];
  const group = (inside: boolean, title: string) => {
    const idx = repos.flatMap((r, i) => ((r.inWorkspace === true) === inside ? [i] : []));
    if (idx.length === 0) return;
    out.push({ kind: "separator", label: title });
    for (const i of idx) {
      const r = repos[i]!;
      const description = inside
        ? r.isWindow
          ? "this window"
          : undefined
        : "not in this workspace";
      out.push({
        kind: "item",
        label: `${inside ? "$(repo)" : "$(warning)"} ${r.name}`,
        ...(description ? { description } : {}),
        repoIndex: i,
      });
    }
  };
  group(true, "in this workspace");
  group(false, "other repositories of the project");
  return out;
}
