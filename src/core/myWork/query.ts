import type { SprintCounts } from "../sprints/model";

// The WIQL of the sprint list (004/FR-001, FR-002): one query for every current sprint, always
// limited to the project (API-WIQL-1), each sprint to the areas of the teams that use it (what its
// sprint board shows, API-TEAM-14), quotes doubled (API-WIQL-10). No sprint → no query at all
// (`1=1` is not valid WIQL, API-WIQL-9).

const quote = (s: string): string => `'${s.replace(/'/g, "''")}'`;

type Area = { value: string; includeChildren: boolean };

/** `([System.AreaPath] UNDER 'A' OR [System.AreaPath] = 'B')`; no area → undefined (no limit). */
function areaCondition(areas: readonly Area[]): string | undefined {
  if (areas.length === 0) return undefined;
  return `(${areas
    .map((a) => `[System.AreaPath] ${a.includeChildren ? "UNDER" : "="} ${quote(a.value)}`)
    .join(" OR ")})`;
}

export interface MyWorkQueryOptions {
  /** The `asOf` of the previous answer: only items changed since then (006/FR-007, API-WIQL-6). */
  changedSince?: string;
}

/** A sprint of the list and the areas of the teams that use it; no area → the whole sprint. */
export interface SprintScope {
  path: string;
  areas: readonly Area[];
}

export function myWorkQuery(
  sprints: readonly SprintScope[],
  options: MyWorkQueryOptions = {},
): string | undefined {
  const byPath = new Map<string, { path: string; areas: Map<string, Area> }>();
  for (const s of sprints) {
    if (!s.path) continue;
    const k = s.path.toLowerCase();
    const at = byPath.get(k) ?? { path: s.path, areas: new Map<string, Area>() };
    byPath.set(k, at);
    for (const a of s.areas) {
      const ak = `${a.value.toLowerCase()}|${a.includeChildren}`;
      if (!at.areas.has(ak)) at.areas.set(ak, a);
    }
  }
  if (byPath.size === 0) return undefined;
  const scopes = [...byPath.values()].map(({ path, areas }) => {
    const iteration = `[System.IterationPath] = ${quote(path)}`;
    const area = areaCondition([...areas.values()]);
    return area ? `(${iteration} AND ${area})` : iteration;
  });
  const conditions = [
    "[System.TeamProject] = @project",
    "[System.AssignedTo] = @Me",
    `(${scopes.join(" OR ")})`,
  ];
  if (options.changedSince)
    conditions.push(`[System.ChangedDate] >= ${quote(options.changedSince)}`);
  return `SELECT [System.Id] FROM WorkItems WHERE ${conditions.join(" AND ")} ORDER BY [System.Id]`;
}

/** The scopes of sprint groups: each sprint with the areas of the teams that use it. */
export const scopesOf = (
  groups: readonly { sprint: { path: string }; teams: readonly { areas: readonly Area[] }[] }[],
): SprintScope[] =>
  groups.map((g) => ({ path: g.sprint.path, areas: g.teams.flatMap((t) => t.areas) }));

/** The query needs `timePrecision=true` when it compares a time (API-WIQL-6). */
export const needsTimePrecision = (options: MyWorkQueryOptions): boolean =>
  options.changedSince !== undefined;

/** Count of a whole sprint (019 FR-011): its items in these states (ids only; count = number of ids). */
export function sprintCountQuery(
  sprintPath: string,
  areas: readonly Area[],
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
  const area = areaCondition(areas);
  if (area) conditions.push(area);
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
