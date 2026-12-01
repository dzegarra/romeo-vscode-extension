import type { SprintCounts } from "../sprints/model";

// The WIQL of the sprint list (004/FR-001, FR-002): one query for every current sprint, always
// limited to the project (API-WIQL-1), sprint paths in one IN with quotes doubled (API-WIQL-10).
// No sprint → no query at all (`1=1` is not valid WIQL, API-WIQL-9).

const quote = (s: string): string => `'${s.replace(/'/g, "''")}'`;

export interface MyWorkQueryOptions {
  /** The `asOf` of the previous answer: only items changed since then (006/FR-007, API-WIQL-6). */
  changedSince?: string;
}

export function myWorkQuery(
  sprintPaths: readonly string[],
  options: MyWorkQueryOptions = {},
): string | undefined {
  const seen = new Set<string>();
  const paths = sprintPaths.filter((p) => {
    const k = p.toLowerCase();
    if (!p || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (paths.length === 0) return undefined;
  const conditions = [
    "[System.TeamProject] = @project",
    "[System.AssignedTo] = @Me",
    `[System.IterationPath] IN (${paths.map(quote).join(", ")})`,
  ];
  if (options.changedSince)
    conditions.push(`[System.ChangedDate] >= ${quote(options.changedSince)}`);
  return `SELECT [System.Id] FROM WorkItems WHERE ${conditions.join(" AND ")} ORDER BY [System.Id]`;
}

/** The query needs `timePrecision=true` when it compares a time (API-WIQL-6). */
export const needsTimePrecision = (options: MyWorkQueryOptions): boolean =>
  options.changedSince !== undefined;

/** Count of a whole sprint (019 FR-011): its items in these states (ids only; count = number of ids). */
export function sprintCountQuery(
  sprintPath: string,
  areas: readonly { value: string; includeChildren: boolean }[],
  states: readonly string[],
  /** Types left out: those of the task level, which the user's cards never include (019 FR-014). */
  excludedTypes: readonly string[] = [],
): string {
  const conditions = [
    "[System.TeamProject] = @project",
    `[System.IterationPath] = ${quote(sprintPath)}`,
    `[System.State] IN (${states.map(quote).join(", ")})`,
  ];
  if (excludedTypes.length > 0)
    conditions.push(`[System.WorkItemType] NOT IN (${excludedTypes.map(quote).join(", ")})`);
  if (areas.length > 0)
    conditions.push(
      `(${areas
        .map((a) => `[System.AreaPath] ${a.includeChildren ? "UNDER" : "="} ${quote(a.value)}`)
        .join(" OR ")})`,
    );
  return `SELECT [System.Id] FROM WorkItems WHERE ${conditions.join(" AND ")}`;
}

/**
 * The bar shows three groups (not started, in progress, done): Resolved goes with done when
 * `resolvedCountsAsDone` is on, else with in progress. The same fold for both count sources.
 */
export function foldCounts(counts: SprintCounts, resolvedDone: boolean): SprintCounts {
  const { Resolved = 0, ...rest } = counts.byCategory;
  const into = resolvedDone ? "Completed" : "InProgress";
  return { ...counts, byCategory: { ...rest, [into]: (rest[into] ?? 0) + Resolved } };
}
