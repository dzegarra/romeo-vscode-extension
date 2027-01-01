// Finding on the Capacity planner's People board (042/FR-001, FR-006, FR-017; 062/FR-003 to FR-013): what matches,
// what stays lit around it, which folds and "+N more" rows have to open to draw it, the matches in walk order and the
// values the filters offer. It reads the board's own groups, lanes and cells; no type, state or field name of a
// process is known here (constitution I). Pure.
import type { AddedField } from "../../find/filterFields";
import {
  isFiltering,
  passesFilters,
  appliedFilters,
  fieldOrder,
  fieldProperty,
  withFieldTypes,
  typeHas,
  type Filterable,
  type PropertyId,
  type TypesWith,
} from "../../find/filters";
import { propertyValues, workflowOrder, type PropertyValues } from "../../find/filterValues";
import { searchExamples, searchFor, type Findable, type FindState } from "../../find/query";
import type { FindMatches } from "../../find/walk";
import { BADGE_ORDER } from "../risks";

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

/** A PBI or Bug with the values the filters look at. */
export type PeopleFindItem = Filterable & { id: number; title: string };

export interface PeopleFindBoard {
  /** As the board draws them, folded or not. */
  groups: readonly PeopleFindGroup[];
  /** Every PBI and Bug read, drawn or not. */
  items: readonly PeopleFindItem[];
  /** The cards a closed row shows in a cell. */
  closed: number;
  /** The process's types with their states, in workflow order: the order of the State values. */
  types?: readonly { name: string; states?: readonly { name: string }[] }[] | undefined;
  /** The types that have Effort, for "None". */
  typesWith?: TypesWith | undefined;
  /** The fields added with More filters…; only a "ready" one filters (062/FR-022). */
  addedFields?: readonly AddedField[] | undefined;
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
  /** `folds` and `rows` are opened at once: there is typed text. With filters alone, only the walk opens. */
  atOnce: boolean;
  /** Rows from the top; within one, from the left, then down. */
  targets: readonly PeopleTarget[];
}

export const personToken = (id: number): string => `item:${String(id)}`;

/** Undefined: not searching (under 2 characters and no filter). A match needs the text and to pass the filters. */
export function findPeople(
  { groups, items, closed, ...board }: PeopleFindBoard,
  state: FindState,
): PeopleFindResult | undefined {
  const findable = (id: number, title: string): Findable => ({
    ids: [id],
    texts: [title, values.get(id)?.assignee?.name],
  });
  const values = new Map(items.map((item) => [item.id, item]));
  const text = searchFor(
    state.text,
    items.map((item) => findable(item.id, item.title)),
  );
  const filters = appliedFilters(state.filters, board.addedFields);
  const filtering = filters.some(isFiltering);
  const typesWith = withFieldTypes(board.typesWith, board.addedFields);
  if (!text && !filtering) return undefined;
  const matches = (id: number, title: string): boolean => {
    const value = values.get(id);
    return (
      (!text || text.matches(findable(id, title))) &&
      (!filtering || (value !== undefined && passesFilters(value, filters, typesWith)))
    );
  };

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
  const atOnce = text !== undefined;
  const similar = text?.similar ?? false;
  return {
    hits,
    lit: hits,
    undrawn,
    similar,
    folds,
    rows,
    cards,
    lanes,
    groups: lit,
    atOnce,
    targets,
  };
}

/** The PBIs and Bugs the board draws, folded or not, each once. */
function boardCards({ groups, items }: PeopleFindBoard): PeopleFindItem[] {
  const drawn = new Set(
    groups.flatMap((g) => g.lanes.flatMap((l) => l.cells.flatMap((c) => c.items.map((i) => i.id)))),
  );
  return items.filter((item) => drawn.has(item.id));
}

/** Examples for the filter bar, from the cards the board draws. */
export const peopleExamples = (board: PeopleFindBoard): string[] =>
  searchExamples(
    boardCards(board).map(({ id, title, assignee }) => ({ id, title, person: assignee?.name })),
  );

/**
 * The properties some card of the board can have, in the order of 062/FR-002: none without a card, and no Assignee.
 * A filtered property stays listed, so it can be removed.
 */
export function peopleProperties(
  board: PeopleFindBoard,
  filtered: readonly PropertyId[] = [],
): PropertyId[] {
  const cards = boardCards(board);
  if (!cards.length) return [];
  const { typesWith } = board;
  const can: Partial<Record<PropertyId, boolean>> = {
    state: cards.some((card) => card.state !== undefined),
    effort: cards.some(
      (card) => card.effort !== undefined || !typesWith || typeHas(card, "effort", typesWith),
    ),
  };
  return [
    ...(["type", "state", "tags", "badges", "effort"] as const).filter(
      (property) => can[property] !== false || filtered.includes(property),
    ),
    ...(board.addedFields ?? []).map((f) => fieldProperty(f.ref)),
  ];
}

/** The values of one property over the board's cards (062/FR-004, FR-005). The ticked ones are listed at 0 too. */
export function peopleValues(
  board: PeopleFindBoard,
  property: PropertyId,
  ticked: readonly string[] = [],
): PropertyValues {
  const cards = boardCards(board);
  let order: readonly string[] | undefined;
  // PBIs and Bugs are one level: by name.
  const types = [...new Set(cards.map((card) => card.type))].sort((a, b) => a.localeCompare(b));
  if (property === "type") order = types;
  if (property === "state")
    order = workflowOrder(
      types.map(
        (type) => board.types?.find((t) => t.name === type)?.states?.map((s) => s.name) ?? [],
      ),
    );
  // Badges without "No sprint" (FR-002): every card of this board is in a sprint's column.
  if (property === "badges") order = BADGE_ORDER;
  order ??= fieldOrder(board.addedFields, property);
  return propertyValues(cards, property, {
    order,
    ticked,
    typesWith: withFieldTypes(board.typesWith, board.addedFields),
  });
}
