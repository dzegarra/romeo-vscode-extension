// Test helper: a planner input from the recorded fixtures of one process (core/planner/fixtures/<slug>).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { TeamFieldValues, TeamIteration } from "../answers";
import type { WorkItem } from "../myWork/model";
import { toSprint } from "../sprints/teamSprints";
import { processModelOf, teamBacklogOf } from "../../../test/support/processFixtures";
import type { ProjectSlug } from "../../../test/fixtures";
import { buildLevels, type LevelChoice } from "./levels";
import type { PlannerInput, PlannerTeam } from "./model";
import { toIterationTree, toTeamSprints, type IterationNode, type Release } from "./release";
import { parseDay } from "./dates";

const dir = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const read = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;

export function plannerFixture(
  slug: ProjectSlug,
  release: Release,
  choice?: LevelChoice,
): PlannerInput {
  const root = join(dir, slug);
  const teamsDir = join(root, "teams");
  const teams: PlannerTeam[] = [];
  let defaultTeam: string | undefined;
  const names = read<{ value: { name: string }[] }>(join(root, "teams.json")).value.map(
    (t) => t.name,
  );
  for (const folder of readdirSync(teamsDir).sort()) {
    const base = join(teamsDir, folder);
    const fields = read<TeamFieldValues>(join(base, "teamfieldvalues.json"));
    const name =
      names.find((n) => n.toLowerCase().replace(/[^a-z0-9]+/g, "-") === folder) ?? folder;
    const iterations = read<{ value: TeamIteration[] }>(join(base, "iterations.json")).value;
    defaultTeam ??= existsSync(join(base, "backlogconfiguration.json")) ? name : undefined;
    teams.push({
      name,
      field: fields.field.referenceName,
      areas: fields.values,
      sprints: toTeamSprints(name, iterations.map(toSprint)),
    });
  }
  const backlog = teamBacklogOf(slug);
  const items = read<{ value: WorkItem[] }>(join(root, "workitems.json")).value;
  return {
    process: processModelOf(slug),
    levels: buildLevels(backlog, choice),
    teams,
    ...(backlog.fieldRoles.effort ? { effortField: backlog.fieldRoles.effort } : {}),
    tree: [toIterationTree(read(join(root, "iteration-tree.json")))],
    release,
    items,
    scopeIds: items.map((w) => w.id),
  };
}

/** Paths of the 050 fixture (a release node that teams select as their own iteration). */
export const RELEASE_NODE = "My Scrum project\\Release 1";
export const NESTED_CHILD = "My Scrum project\\Release 1\\C Sprint 1";
export const UX_TEAM = "User Experience Team";
export const NESTED_TEAM = "Nested Team";

/**
 * The scrum fixture with the release node of 050: `Release 1` is dated, the UX team selected it as its only
 * iteration (area `UX`), Teams B and C keep their own sprints under it, and the nested team selected the node
 * and its child `C Sprint 1` (area `Nested`). Plain data: the story tests add their items.
 */
export function releaseNodeFixture(): PlannerInput {
  const base = plannerFixture("scrum", { kind: "node", path: RELEASE_NODE });
  const dated = (n: IterationNode): IterationNode =>
    n.path === RELEASE_NODE
      ? { ...n, start: parseDay("2026-11-09"), end: parseDay("2027-02-05"), children: n.children }
      : { ...n, children: n.children.map(dated) };
  const own = (team: string, area: string, paths: [string, string][]): PlannerTeam => ({
    name: team,
    field: "System.AreaPath",
    areas: [{ value: `My Scrum project\\${area}`, includeChildren: true }],
    defaultValue: `My Scrum project\\${area}`,
    sprints: toTeamSprints(
      team,
      paths.map(([path, name], i) => ({
        id: `${area}-${i}`,
        name,
        path,
        start: i === 0 ? "2026-11-09" : "2026-11-16",
        finish: i === 0 ? "2027-02-05" : "2026-12-04",
      })),
    ),
  });
  return {
    ...base,
    tree: base.tree.map(dated),
    teams: [
      ...base.teams,
      own(UX_TEAM, "UX", [[RELEASE_NODE, "Release 1"]]),
      own(NESTED_TEAM, "Nested", [
        [RELEASE_NODE, "Release 1"],
        [NESTED_CHILD, "C Sprint 1"],
      ]),
    ],
  };
}
