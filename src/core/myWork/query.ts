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
