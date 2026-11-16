import type { AreaValue, Team } from "../sprints/model";
import { pathIsUnder, samePath } from "../sprints/paths";
import type { BoardMarker } from "./model";

// "On no sprint board" (004 story 5, FR-009, API-TEAM-14): a sprint board shows an item only to
// a team that owns its area AND selected its sprint. Silent whenever an input is unknown.

export interface TeamPlan {
  name: string;
  /** undefined when the team's areas could not be read. */
  areas?: readonly AreaValue[];
  /** Item-format paths of the sprints the team selected; undefined when unknown. */
  sprintPaths?: readonly string[];
}

export function boardMarker(
  areaPath: string,
  iterationPath: string,
  sprintName: string,
  teams: readonly TeamPlan[],
): BoardMarker | undefined {
  if (!areaPath || !iterationPath || teams.length === 0) return undefined;
  if (teams.some((t) => t.areas === undefined)) return undefined;
  const covering = teams.filter((t) =>
    (t.areas ?? []).some((a) => pathIsUnder(areaPath, a.value, a.includeChildren)),
  );
  if (covering.length === 0) return undefined;
  if (covering.some((t) => t.sprintPaths === undefined)) return undefined;
  if (covering.some((t) => (t.sprintPaths ?? []).some((p) => samePath(p, iterationPath))))
    return undefined;
  return { area: areaPath, teams: covering.map((t) => t.name), sprint: sprintName };
}

/**
 * What the board check knows of one project team (003 story 4, FR-007). `undefined` team = its
 * settings could not be read: the plan has no areas, so the check stays silent. A team with no
 * sprints or no area shows no item on any board, so it is left out (never a false marker).
 */
export function teamPlan(name: string, team: Team | undefined): TeamPlan | undefined {
  if (!team) return { name };
  if (team.problems.includes("noSprints") || team.problems.includes("noArea")) return undefined;
  return { name: team.name, areas: team.areas, sprintPaths: team.sprints.map((s) => s.path) };
}
