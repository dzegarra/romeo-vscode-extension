import type { TeamBacklogModel } from "../process/model";
import { includesName } from "../process/names";
import type { GlossaryType, LevelGroup } from "./model";

// Work item types by backlog level (053/FR-003). Membership comes from the process (the type's
// backlog behavior, API-PROCX-2); the level names and their order from the default team's backlog
// configuration, matched to a behavior by the non-bug types the level lists (a team's bug setting
// puts Bug on a level, but Bug is not a member of it). Pure.

export const OTHER_TYPES = "Other work item types";

/**
 * Groups in level order (highest first), then "Other work item types" for types on no level and
 * Bug types. A level with no work item type has no group. Without a backlog: one group, no name.
 */
export function groupByLevel(
  types: readonly GlossaryType[],
  backlog: Pick<TeamBacklogModel, "levels" | "bugTypes"> | undefined,
): LevelGroup[] {
  const all = types.map((t) => t.name);
  if (!backlog) return all.length > 0 ? [{ types: all, bugs: [] }] : [];

  const isBug = (t: GlossaryType) => includesName(backlog.bugTypes, t.name);
  // Types on a backlog level in the process. Bug never is: the team's bug setting places it.
  const members = types.filter((t) => t.behavior && !isBug(t));
  const byBehavior = new Map<string, GlossaryType[]>();
  for (const t of members) byBehavior.set(t.behavior!, [...(byBehavior.get(t.behavior!) ?? []), t]);

  // Each behavior goes to the level that lists most of its types (the first on a tie).
  const levelIndexByBehavior = new Map<string, number>();
  for (const [behavior, members] of byBehavior) {
    let best = -1;
    let bestCount = 0;
    backlog.levels.forEach((l, i) => {
      const n = members.filter((t) => includesName(l.types, t.name)).length;
      if (n > bestCount) [best, bestCount] = [i, n];
    });
    if (best >= 0) levelIndexByBehavior.set(behavior, best);
  }

  const groups: LevelGroup[] = [];
  backlog.levels.forEach((level, i) => {
    const names = members
      .filter((t) => levelIndexByBehavior.get(t.behavior!) === i)
      .map((t) => t.name);
    if (names.length > 0) groups.push({ name: level.name, types: names, bugs: [] });
  });
  const placed = new Set(groups.flatMap((g) => g.types));
  const rest = types.filter((t) => !placed.has(t.name));
  if (rest.length > 0)
    groups.push({
      name: OTHER_TYPES,
      types: rest.map((t) => t.name),
      bugs: rest.filter(isBug).map((t) => t.name),
    });
  return groups;
}
