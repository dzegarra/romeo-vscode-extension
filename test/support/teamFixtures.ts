import type {
  ListAnswer,
  TeamFieldValues,
  TeamIteration,
  TeamSettings,
} from "../../src/core/answers";
import type { Team } from "../../src/core/sprints/model";
import { buildTeam } from "../../src/core/sprints/teamSprints";
import {
  isErrorAnswer,
  type ErrorAnswer,
  projectFixture,
  teamAnswer,
  type ProjectSlug,
} from "../fixtures";

/** A Team built from the recorded answers of one fixture team. */
export function teamOf(slug: ProjectSlug, name?: string): Team {
  const t = name
    ? projectFixture(slug).teams.find((x) => x.name === name || x.slug === name)!
    : projectFixture(slug).teams.find((x) => x.isDefault)!;
  const ok = <T>(v: T | ErrorAnswer): T | undefined => (isErrorAnswer(v) ? undefined : v);
  return buildTeam({
    id: t.id,
    name: t.name,
    member: t.isDefault,
    settings: ok(teamAnswer<TeamSettings>(slug, t.slug, "teamsettings.json")),
    fields: ok(teamAnswer<TeamFieldValues>(slug, t.slug, "teamfieldvalues.json")),
    iterations:
      ok(teamAnswer<ListAnswer<TeamIteration>>(slug, t.slug, "iterations.json"))?.value ?? [],
  });
}
