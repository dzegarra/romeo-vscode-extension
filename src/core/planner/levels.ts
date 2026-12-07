import type { BacklogLevel, TeamBacklogModel } from "../process/model";
import { includesName } from "../process/names";

// Levels of the release planner (032/FR-006), from the first planner team's backlogconfiguration
// (API-PROC-1, API-PROCX-5). Types map to levels by that table, never by name; `hidden`
// (backlogVisibilities) is ignored.

export interface PlannerLevel {
  /** `Microsoft.*Category` or `Custom.<guid>`. */
  id: string;
  /** The process's own name of the level, from its backlog configuration. */
  name: string;
  types: string[];
  /** The level's default type (backlogconfiguration's defaultWorkItemType), when it is among `types`. */
  defaultType?: string;
  color?: string;
}

/** Options > Levels: the card level, and the group level above it (null: none). */
export interface LevelChoice {
  cardId: string;
  groupId: string | null;
}

export interface PlannerLevels {
  /** PBI cards: the requirement level; bugs are included only when they behave as requirements. */
  requirement: PlannerLevel | undefined;
  /** The task backlog level (its types are the child Tasks a move takes along); none when it holds no type. */
  task?: PlannerLevel;
  /** Portfolio levels that hold a type, highest first. */
  portfolio: PlannerLevel[];
  card: PlannerLevel | undefined;
  group: PlannerLevel | undefined;
  /** Level ids the Options > Levels picker offers as card level, highest first. */
  cardChoices: string[];
  /** Level ids offered as group level for a card level (those above it). */
  groupChoices: (cardId: string) => string[];
}

const toLevel = (l: BacklogLevel, types: string[] = l.types): PlannerLevel => ({
  id: l.id,
  name: l.name,
  types,
  ...(l.defaultType && includesName(types, l.defaultType) ? { defaultType: l.defaultType } : {}),
  ...(l.color ? { color: l.color } : {}),
});

export function buildLevels(team: TeamBacklogModel, choice?: LevelChoice): PlannerLevels {
  const portfolio = team.levels.filter((l) => l.kind === "portfolio" && l.types.length > 0);
  const req = team.levels.find((l) => l.kind === "requirement");
  // Bugs are cards only for teams whose bugs behave as requirements (API-TEAM-4).
  const reqTypes = req
    ? team.bugPlacement === "requirements"
      ? req.types
      : req.types.filter((t) => !includesName(team.bugTypes, t))
    : [];
  const requirement = req && reqTypes.length > 0 ? toLevel(req, reqTypes) : undefined;
  const levels = portfolio.map((l) => toLevel(l));
  const taskLevel = team.levels.find((l) => l.kind === "task");

  const defaultCard = levels.length > 0 ? levels.length - 1 : -1;
  let cardIdx = defaultCard;
  let groupIdx = defaultCard > 0 ? defaultCard - 1 : -1;
  if (choice) {
    const c = levels.findIndex((l) => l.id === choice.cardId);
    if (c >= 0) {
      cardIdx = c;
      const g = choice.groupId === null ? -1 : levels.findIndex((l) => l.id === choice.groupId);
      groupIdx = g >= 0 && g < c ? g : -1;
    }
  }

  return {
    requirement,
    ...(taskLevel && taskLevel.types.length > 0 ? { task: toLevel(taskLevel) } : {}),
    portfolio: levels,
    card: levels[cardIdx],
    group: levels[groupIdx],
    cardChoices: levels.map((l) => l.id),
    groupChoices: (cardId) => {
      const c = levels.findIndex((l) => l.id === cardId);
      return c < 0 ? [] : levels.slice(0, c).map((l) => l.id);
    },
  };
}

/** The level a type belongs to among the planner's levels (requirement, card, group), by the table. */
export function plannerLevelOfType(
  levels: PlannerLevels,
  type: string,
): "requirement" | "card" | "group" | undefined {
  if (levels.requirement && includesName(levels.requirement.types, type)) return "requirement";
  if (levels.card && includesName(levels.card.types, type)) return "card";
  if (levels.group && includesName(levels.group.types, type)) return "group";
  return undefined;
}

export interface ParentLinked {
  type: string;
  parentId?: number | undefined;
}

/**
 * Nearest ancestor of `item` whose type is on `level`, walking the parent links (not the item
 * itself). `undefined` when the chain ends or loops first.
 */
export function nearestAncestor<T extends ParentLinked>(
  item: ParentLinked,
  level: PlannerLevel | undefined,
  byId: (id: number) => T | undefined,
): T | undefined {
  if (!level) return undefined;
  const seen = new Set<number>();
  let parentId = item.parentId;
  while (parentId !== undefined && !seen.has(parentId)) {
    seen.add(parentId);
    const parent = byId(parentId);
    if (!parent) return undefined;
    if (includesName(level.types, parent.type)) return parent;
    parentId = parent.parentId;
  }
  return undefined;
}

/** Names of the levels for texts that count cards (a count followed by the level name). */
export function levelNames(levels: PlannerLevels): {
  requirement?: string;
  card?: string;
  group?: string;
} {
  return {
    ...(levels.requirement ? { requirement: levels.requirement.name } : {}),
    ...(levels.card ? { card: levels.card.name } : {}),
    ...(levels.group ? { group: levels.group.name } : {}),
  };
}
