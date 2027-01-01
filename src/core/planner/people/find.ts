// Finding on the Capacity planner's People board (042/FR-001, FR-006, FR-017): what matches, what stays lit around
// it, which folds and "+N more" rows have to open to draw it, and the matches in walk order. It reads the board's own
// groups, lanes and cells; no type, state or field name of a process is known here (constitution I). Pure.
import { matcher, type FindState } from "../../find/query";
import type { FindMatches } from "../../find/walk";

export interface PeopleFindLane {
  key: string;
  /** The sprints from the left, each with its cards from the top. */
  cells: readonly { items: readonly { id: number; title: string }[] }[];
}

export interface PeopleFindGroup {
  key: string;
  /** A section (a team, a person) holds the groups after it, up to the next section. */
  section?: boolean | undefined;
  /** Its key in the folds; none: it does not fold. */
  fold?: string | null | undefined;
  lanes: readonly PeopleFindLane[];
}

export interface PeopleFindBoard {
  /** As the board draws them, folded or not. */
  groups: readonly PeopleFindGroup[];
  /** Every PBI and Bug read, drawn or not, with the assignee's name. */
  items: readonly { id: number; title: string; assignee?: { name: string } | undefined }[];
  /** The cards a closed row shows in a cell. */
  closed: number;
}

export interface PeopleTarget {
  token: string;
  id: number;
  /** What has to stay open for the card to be drawn: these folds and, behind "+N more", this row. */
  folds: readonly string[];
  row?: string;
}

export interface PeopleFindResult extends FindMatches {
  /** The folds (teams, activity groups, people) that hold a match. */
  folds: ReadonlySet<string>;
  /** The lanes with a match behind "+N more". */
  rows: ReadonlySet<string>;
  /** What stays lit on the board: the matching cards, and the lanes and groups (sections too) that hold one. */
  cards: ReadonlySet<number>;
  lanes: ReadonlySet<string>;
  groups: ReadonlySet<string>;
  /** Rows from the top; within one, from the left, then down. */
  targets: readonly PeopleTarget[];
}

export const personToken = (id: number): string => `item:${String(id)}`;

/** Undefined: not searching (under 2 characters). */
export function findPeople(
  { groups, items, closed }: PeopleFindBoard,
  state: FindState,
): PeopleFindResult | undefined {
  const text = matcher(state.text);
  if (!text) return undefined;
  const names = new Map(items.map((item) => [item.id, item.assignee?.name]));
  const matches = (id: number, title: string): boolean =>
    text({ id, title, person: names.get(id) });

  const drawn = new Set<number>();
  const cards = new Set<number>();
  const lanes = new Set<string>();
  const lit = new Set<string>();
  const folds = new Set<string>();
  const rows = new Set<string>();
  const targets: PeopleTarget[] = [];
  let section: PeopleFindGroup | undefined;
  const light = (group: PeopleFindGroup): void => {
    lit.add(group.key);
    if (typeof group.fold === "string") folds.add(group.fold);
  };

  for (const group of groups) {
    if (group.section) section = group;
    for (const lane of group.lanes) {
      for (const cell of lane.cells) {
        cell.items.forEach((item, index) => {
          drawn.add(item.id);
          if (!matches(item.id, item.title)) return;
          if (!cards.has(item.id)) {
            const held = [section?.fold, group.fold].filter((key) => typeof key === "string");
            targets.push({
              token: personToken(item.id),
              id: item.id,
              folds: held,
              ...(index >= closed ? { row: lane.key } : {}),
            });
          }
          cards.add(item.id);
          lanes.add(lane.key);
          light(group);
          if (section) light(section);
          if (index >= closed) rows.add(lane.key);
        });
      }
    }
  }

  const hits = new Set(targets.map((target) => target.token));
  const undrawn = items.some((item) => !drawn.has(item.id) && matches(item.id, item.title));
  return { hits, lit: hits, undrawn, folds, rows, cards, lanes, groups: lit, targets };
}
