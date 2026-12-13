// What a drop of a PBI or Bug on the People board does (035/FR-015): give it to a person, unassign it on a pool, or the
// plain move of its own lane (032). The rules are `core/planner/people/assign.ts`'s; this joins them to a lane and a cell.
import { canAssign, dropLabel } from "../../core/planner/people/assign.ts";
import type { CapacityMode } from "../../core/planner/people/settings.ts";

/** A lane of the board as the drop sees it. */
export interface DropLane {
  team: string;
  /** A person's lane (`person` is their key) or a pool of unassigned items (an activity's, or any). */
  kind: "person" | "pool";
  person?: string;
  /** The person's activities in this team. */
  activities: readonly string[];
  /** A pool's activity; none: any. */
  activity?: string;
  /** The sprints of the lane, by `col`. */
  cells: readonly { col: number; sprint: string }[];
}

/** The card in the hand. */
export interface DropItem {
  team: string;
  /** The name of the sprint it is in. */
  sprint: string;
  /** The key of its assignee; none: unassigned. */
  assignee?: string;
  activity?: string;
}

export type DropOutcome =
  | { kind: "none" }
  | { kind: "refused"; label: string }
  | { kind: "move"; label: string; team: string; sprint: string }
  | { kind: "assign"; label: string; person?: string; sprint: string };

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The outcome of dropping `item` on the cell `col` of `lane`. */
export function dropOutcome(
  mode: CapacityMode | undefined,
  item: DropItem,
  lane: DropLane,
  col: number,
  nameOf: (person: string) => string = (p) => p,
): DropOutcome {
  const cell = lane.cells.find((c) => c.col === col);
  if (!cell) return { kind: "none" };
  const own =
    lane.kind === "person"
      ? item.assignee !== undefined && item.assignee === lane.person
      : item.assignee === undefined &&
        (lane.activity === undefined || lane.activity === item.activity);
  if (own) {
    if (lane.team !== item.team) return { kind: "refused", label: "Another team." };
    if (same(cell.sprint, item.sprint)) return { kind: "none" };
    return {
      kind: "move",
      label: `Move to ${cell.sprint}`,
      team: lane.team,
      sprint: cell.sprint,
    };
  }
  const target =
    lane.kind === "person"
      ? ({
          kind: "person",
          person: lane.person ?? "",
          team: lane.team,
          activities: lane.activities,
        } as const)
      : ({
          kind: "pool",
          team: lane.team,
          ...(lane.activity === undefined ? {} : { activity: lane.activity }),
        } as const);
  const check = canAssign(
    mode,
    { team: item.team, ...(item.activity === undefined ? {} : { activity: item.activity }) },
    target,
    nameOf,
  );
  if (!check.ok) return { kind: "refused", label: dropLabel(check, undefined, undefined) };
  const who = lane.kind === "person" ? nameOf(lane.person ?? "") : undefined;
  return {
    kind: "assign",
    label: dropLabel(check, who, cell.sprint),
    ...(lane.kind === "person" && lane.person !== undefined ? { person: lane.person } : {}),
    sprint: cell.sprint,
  };
}
