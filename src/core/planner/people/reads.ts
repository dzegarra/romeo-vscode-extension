// What the capacity reads ask for (035/FR-023): the WIQL of a team's Tasks and of its Completed requirements, the
// sprints a read covers, the key of a person. Pure; states by category and types by level, never by name (I).
import type { ProcessModel } from "../../process/model";
import type { Day } from "../dates";
import { quote, type TeamFieldArea } from "../query";
import type { TeamSprint } from "../release";

/** Identity id, else sign-in name (API-TEAM-19, API-PPL-1), lower-cased: the key that joins pages, Tasks and PBIs. */
export const personKey = (
  p: { id?: string; uniqueName?: string } | undefined,
): string | undefined => {
  const key = (p?.id || p?.uniqueName || "").toLowerCase();
  return key === "" ? undefined : key;
};

function clauses(
  types: readonly string[],
  paths: readonly string[],
  areas: readonly TeamFieldArea[],
  state: string | undefined,
): string | undefined {
  if (types.length === 0 || paths.length === 0 || areas.length === 0) return undefined;
  const where = areas.map(
    (a) => `[${a.field}] ${a.includeChildren ? "UNDER" : "="} ${quote(a.value)}`,
  );
  return [
    "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project",
    `[System.WorkItemType] IN (${types.map(quote).join(", ")})`,
    ...(state ? [state] : []),
    `[System.IterationPath] IN (${paths.map(quote).join(", ")})`,
    `(${where.join(" OR ")})`,
  ].join(" AND ");
}

/** The Tasks of a team in some sprints, not Removed. Undefined when there is nothing to ask. */
export function tasksQuery(input: {
  types: readonly string[];
  removedStates: readonly string[];
  paths: readonly string[];
  areas: readonly TeamFieldArea[];
}): string | undefined {
  const state = input.removedStates.length
    ? `[System.State] NOT IN (${input.removedStates.map(quote).join(", ")})`
    : undefined;
  return clauses(input.types, input.paths, input.areas, state);
}

/**
 * The Completed items of a team in some sprints. `IN GROUP 'Completed'` answers 0 with no error (API-WI-27), so the
 * state names are those of the Completed category in the process.
 */
export function completedQuery(input: {
  types: readonly string[];
  completedStates: readonly string[];
  paths: readonly string[];
  areas: readonly TeamFieldArea[];
}): string | undefined {
  if (input.completedStates.length === 0) return undefined;
  return clauses(
    input.types,
    input.paths,
    input.areas,
    `[System.State] IN (${input.completedStates.map(quote).join(", ")})`,
  );
}

/** The names of the states of the Completed category in these types of the process. */
export function completedStates(process: ProcessModel, types: readonly string[]): string[] {
  const wanted = new Set(types.map((t) => t.toLowerCase()));
  const names = new Set<string>();
  for (const type of process.types) {
    if (!wanted.has(type.name.toLowerCase())) continue;
    for (const state of type.states) if (state.category === "Completed") names.add(state.name);
  }
  return [...names];
}

/** The last `count` sprints that ended before `today`, oldest first. */
export function lastPastSprints(
  sprints: readonly TeamSprint[],
  today: Day,
  count: number,
): TeamSprint[] {
  return sprints
    .filter((s) => s.end < today)
    .sort((a, b) => a.end - b.end)
    .slice(-Math.max(1, Math.floor(count)));
}

/** The first day a sprint starts after `today`: until then the velocity of past sprints cannot change much. */
export const nextSprintStart = (sprints: readonly TeamSprint[], today: Day): Day | undefined =>
  sprints
    .map((s) => s.start)
    .filter((d) => d > today)
    .sort((a, b) => a - b)[0];
