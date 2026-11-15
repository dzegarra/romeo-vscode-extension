import type {
  BacklogConfiguration,
  ListAnswer,
  ProcessWorkItemType,
  TeamSettings,
  TypeCategory,
  TypeState,
} from "../../src/core/answers";
import { buildProcessModel } from "../../src/core/process/processModel";
import { buildTeamBacklog } from "../../src/core/process/teamBacklog";
import type { ProcessModel, TeamBacklogModel } from "../../src/core/process/model";
import {
  isErrorAnswer,
  projectAnswer,
  projectFixture,
  teamAnswer,
  type ProjectSlug,
} from "../fixtures";

// Builders over the recorded fixtures, shared by the tests of 002, 003 and 004.

export function processModelOf(slug: ProjectSlug): ProcessModel {
  const p = projectFixture(slug);
  return buildProcessModel({
    templateTypeId: p.templateTypeId,
    categories: projectAnswer<ListAnswer<TypeCategory>>(slug, "workitemtypecategories.json").value,
    processTypes: projectAnswer<ListAnswer<ProcessWorkItemType>>(slug, "process-workitemtypes.json")
      .value,
  });
}

export function typeStatesOf(slug: ProjectSlug, typeName: string): TypeState[] {
  const file = typeName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return projectAnswer<ListAnswer<TypeState>>(slug, `type-states/${file}.json`).value;
}

export function teamBacklogOf(slug: ProjectSlug, team?: string): TeamBacklogModel {
  const t = team ?? projectFixture(slug).teams.find((x) => x.isDefault)!.name;
  const config = teamAnswer<BacklogConfiguration>(slug, t, "backlogconfiguration.json");
  const settings = teamAnswer<TeamSettings>(slug, t, "teamsettings.json");
  if (isErrorAnswer(config)) throw new Error(`${slug}/${t} has no backlog configuration`);
  return buildTeamBacklog(
    config,
    isErrorAnswer(settings) ? undefined : settings,
    processModelOf(slug),
  );
}
