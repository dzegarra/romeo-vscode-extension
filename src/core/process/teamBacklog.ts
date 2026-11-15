import type { BacklogConfiguration, BacklogLevelAnswer, TeamSettings } from "../answers";
import { fieldRoles } from "./fieldRoles";
import type {
  BacklogLevel,
  BugPlacement,
  LevelKind,
  ProcessModel,
  TeamBacklogModel,
} from "./model";
import { includesName, sameName } from "./names";

// Builds the TeamBacklogModel of one team (002/FR-001, FR-002, FR-007, FR-008).

function level(
  answer: BacklogLevelAnswer,
  kind: LevelKind,
  settings: TeamSettings | undefined,
  hiddenIds: readonly string[],
): BacklogLevel {
  const visibility = settings?.backlogVisibilities?.[answer.id];
  return {
    id: answer.id,
    name: answer.name,
    rank: answer.rank,
    kind,
    types: answer.workItemTypes.map((t) => t.name),
    ...(answer.defaultWorkItemType ? { defaultType: answer.defaultWorkItemType.name } : {}),
    ...(answer.color ? { color: answer.color } : {}),
    hidden:
      visibility === false ||
      (visibility === undefined && (hiddenIds.includes(answer.id) || answer.isHidden === true)),
  };
}

export function buildTeamBacklog(
  config: BacklogConfiguration,
  settings: TeamSettings | undefined,
  process: ProcessModel,
): TeamBacklogModel {
  const hiddenIds = config.hiddenBacklogs ?? [];
  const levels = [
    ...[...config.portfolioBacklogs]
      .sort((a, b) => b.rank - a.rank)
      .map((b) => level(b, "portfolio", settings, hiddenIds)),
    level(config.requirementBacklog, "requirement", settings, hiddenIds),
    level(config.taskBacklog, "task", settings, hiddenIds),
  ].filter((l) => l.types.length > 0); // a custom level with no type (API-PROCX-16)

  // Bug placement follows the level type lists, not bugsBehavior alone (FR-002).
  const requirement = levels.find((l) => l.kind === "requirement");
  const task = levels.find((l) => l.kind === "task");
  const bugIn = (l: BacklogLevel | undefined) =>
    process.bugTypes.some((b) => l !== undefined && includesName(l.types, b));
  let bugPlacement: BugPlacement = "off";
  if (bugIn(requirement)) bugPlacement = "requirements";
  else if (bugIn(task)) bugPlacement = "tasks";

  const onLevel = (name: string) => levels.some((l) => includesName(l.types, name));
  // A disabled type joins Microsoft.HiddenCategory (API-PROCX-19) but its items still exist:
  // it stays an "other type" so they can be listed (FR-009).
  const otherTypes = process.types
    .filter((t) => !onLevel(t.name) && (t.disabled || !includesName(process.hiddenTypes, t.name)))
    .map((t) => t.name);

  return {
    levels,
    bugPlacement,
    bugTypes: process.bugTypes,
    fieldRoles: fieldRoles(config.backlogFields.typeFields),
    otherTypes,
  };
}

export function levelOfType(team: TeamBacklogModel, type: string): BacklogLevel | undefined {
  return team.levels.find((l) => l.types.some((t) => sameName(t, type)));
}
