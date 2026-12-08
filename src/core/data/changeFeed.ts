// The change feed (036/FR-009): pure helpers. The caller runs the WIQL (timePrecision=true,
// API-WIQL-6) and applies the results; nothing here touches the network.

/** WIQL answers stop at this many ids (same cap as the My Work store). */
export const WIQL_CAP = 20_000;

const quote = (s: string): string => `'${s.replace(/'/g, "''")}'`;

/** Ids changed in `project` since `asOf`. Run with `timePrecision=true`. */
export const feedWiql = (project: string, asOf: string): string =>
  `SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = ${quote(project)} AND [System.ChangedDate] >= ${quote(asOf)}`;

/** Changed ids that are held: only those are re-read. Sorted, no duplicates. */
export function idsToReread(
  changedIds: readonly number[],
  held: ReadonlySet<number> | ((id: number) => boolean),
): number[] {
  const has = typeof held === "function" ? held : (id: number) => held.has(id);
  return [...new Set(changedIds)].filter(has).sort((a, b) => a - b);
}

/** Keys of held queries whose project saw any change (a new item may join the result). */
export function queriesToRerun(
  changedByProject: ReadonlyMap<string, readonly number[]>,
  queries: readonly { key: string; project: string }[],
): string[] {
  return queries
    .filter((q) => (changedByProject.get(q.project)?.length ?? 0) > 0)
    .map((q) => q.key);
}

/** The server's `asOf` when present; a failed or empty answer never moves the mark back. */
export const nextWatermark = (
  prev: string | undefined,
  answerAsOf: string | undefined,
): string | undefined => (answerAsOf ? answerAsOf : prev);

/** True when the answer hit the cap: treat every held id of the project as changed. */
export const feedOverflowed = (count: number): boolean => count >= WIQL_CAP;
