// Several cards dragged together to one day (FR-010): each goes to the sprint of its own lane's team
// that holds the day, one already there stays, and one refusal refuses all of them. Projected sprints of one
// cadence are asked for (`needs`, 040/FR-015). Pure.
import { samePath } from "../sprints/paths";
import type { Day } from "./dates";
import { slotAtDay } from "./drop";
import { needsOf, notCreated, SEVERAL_CADENCES, type SprintNeeds } from "./needs";
import type { TeamSprint } from "./release";

export interface GroupItem {
  id: number;
  /** The lane (the team's name). */
  lane: string;
  iterationPath: string;
}

export interface GroupMove {
  item: GroupItem;
  sprint: TeamSprint;
}

export interface GroupDrop {
  moves: GroupMove[];
  /** Already in the sprint of that day: listed, not written. */
  stays: GroupItem[];
  /** Why none of them moves; names the item that refuses. */
  refusal?: string;
  /** Projected sprints that moves land in: to create before anything is written (their `sprint` has no path). */
  needs?: SprintNeeds;
}

/**
 * Where the picked cards land on `day`. `items` are the cards the host found for the picked ids (a
 * missing id refuses); `sprints` are the planner's sprints of every team.
 */
export function checkGroupDrop(
  ids: readonly number[],
  items: ReadonlyMap<number, GroupItem>,
  sprints: readonly TeamSprint[],
  day: Day,
): GroupDrop {
  const drop: GroupDrop = { moves: [], stays: [] };
  const refuse = (id: number, reason: string): GroupDrop => ({
    moves: [],
    stays: [],
    refusal: `#${String(id)}: ${reason}`,
  });
  for (const id of new Set(ids)) {
    const item = items.get(id);
    if (!item) return refuse(id, "It is not on the plan: refresh it.");
    const sprint = slotAtDay(
      sprints.filter((s) => s.team === item.lane),
      day,
    )?.sprint;
    if (!sprint) return refuse(id, `There is no sprint of ${item.lane} there.`);
    if (
      !sprint.projected &&
      item.iterationPath.trim() &&
      samePath(sprint.path, item.iterationPath.trim())
    ) {
      drop.stays.push(item);
      continue;
    }
    if (sprint.projected && !sprint.cadence) return refuse(id, notCreated(sprint.name));
    drop.moves.push({ item, sprint });
  }
  if (!drop.moves.length) return { ...drop, refusal: "They are all in that sprint already." };
  const needs = needsOf(drop.moves.map((m) => m.sprint));
  if (needs === "several") return { moves: [], stays: [], refusal: SEVERAL_CADENCES };
  return needs ? { ...drop, needs } : drop;
}
