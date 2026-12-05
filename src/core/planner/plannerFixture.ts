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
import { toIterationTree, toTeamSprints, type Release } from "./release";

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
