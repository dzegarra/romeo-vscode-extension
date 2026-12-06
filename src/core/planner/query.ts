// The WIQL of the release planner (FR-015): the items of the drawn levels in the planner teams' team
// field values, in the release's iterations, not Removed, in backlog order. Pure.
import type { ProcessModel } from "../process/model";
import type { Release, TeamSprint } from "./release";
import { sprintsInRelease } from "./release";

export const quote = (s: string): string => `'${s.replace(/'/g, "''")}'`;

/** One value of a team's team field (API-TEAM-6). */
export interface TeamFieldArea {
  /** The reference name of the team field, usually `System.AreaPath`. */
  field: string;
  value: string;
  includeChildren: boolean;
}

export interface PlannerQueryInput {
  /** The types of the drawn levels: requirement, card and group (never typed by name here). */
  types: readonly string[];
  /** The team field values of every planner team. */
  areas: readonly TeamFieldArea[];
  release: Release;
  /** Every planner team's dated sprints (a range release takes those that overlap it). */
  sprints: readonly TeamSprint[];
  /** The states of the Removed category (`removedStates`). */
  removedStates?: readonly string[];
  /** The field of the Order role, for the backlog order. */
  orderField?: string;
}

/** The names of the states that are in the Removed category in any type of the process. */
export function removedStates(process: ProcessModel): string[] {
  const names = new Set<string>();
  for (const type of process.types) {
    for (const state of type.states) if (state.category === "Removed") names.add(state.name);
  }
  return [...names];
}

/** `UNDER` the node (the node itself is in: "No sprint"), or `IN` the sprints that overlap the range. */
function iterationClause(release: Release, sprints: readonly TeamSprint[]): string | undefined {
  if (release.kind === "node") return `[System.IterationPath] UNDER ${quote(release.path)}`;
  const paths = [...new Set(sprintsInRelease(release, sprints).map((s) => s.path))];
  return paths.length > 0
    ? `[System.IterationPath] IN (${paths.map(quote).join(", ")})`
    : undefined;
}

/**
 * The query of the plan. Undefined when there is nothing to ask: no type, no team field value (an empty condition
 * would read the whole release) or a range with no sprint.
 */
export function buildPlannerQuery(input: PlannerQueryInput): string | undefined {
  const unique = new Map<string, TeamFieldArea>();
  for (const area of input.areas) {
    const key = `${area.field}|${area.value.toLowerCase()}|${String(area.includeChildren)}`;
    if (!unique.has(key)) unique.set(key, area);
  }
  const iteration = iterationClause(input.release, input.sprints);
  if (unique.size === 0 || input.types.length === 0 || !iteration) return undefined;
  const where = [...unique.values()].map(
    (a) => `[${a.field}] ${a.includeChildren ? "UNDER" : "="} ${quote(a.value)}`,
  );
  const conditions = [
    "[System.TeamProject] = @project",
    `[System.WorkItemType] IN (${input.types.map(quote).join(", ")})`,
    ...(input.removedStates?.length
      ? [`[System.State] NOT IN (${input.removedStates.map(quote).join(", ")})`]
      : []),
    iteration,
    `(${where.join(" OR ")})`,
  ];
  const order = [...(input.orderField ? [`[${input.orderField}]`] : []), "[System.Id]"];
  return `SELECT [System.Id] FROM WorkItems WHERE ${conditions.join(" AND ")} ORDER BY ${order.join(", ")}`;
}

/** The items of the planner's types changed in the project since a moment of the server (an ISO date and time; PLANNER-187). */
export function buildChangedSinceQuery(types: readonly string[], since: string): string {
  return [
    "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project",
    `AND [System.WorkItemType] IN (${types.map(quote).join(", ")})`,
    `AND [System.ChangedDate] >= ${quote(since)}`,
  ].join(" ");
}

/** The query of the plan narrowed to some ids: which of them are in the plan now. */
export function narrowToIds(planQuery: string, ids: readonly number[]): string {
  const order = planQuery.lastIndexOf(" ORDER BY ");
  const where = order < 0 ? planQuery : planQuery.slice(0, order);
  return `${where} AND [System.Id] IN (${ids.join(", ")})`;
}
