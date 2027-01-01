// Find and filter on the Sprint timeline (042/FR-001, FR-018, FR-019; 062/FR-002 to FR-012): which rows match,
// which stay lit, what must open for one row and the values the filters offer. Pure: it reads the model the page
// holds and opens nothing. No type or field name of a process is known here (constitution I).
import {
  isFiltering,
  passesFilters,
  appliedFilters,
  fieldOrder,
  fieldProperty,
  withFieldTypes,
  type Filterable,
  type PropertyId,
  type TypesWith,
} from "../find/filters.ts";
import { propertyValues, type PropertyValues } from "../find/filterValues.ts";
import { searchExamples, searchFor, type Findable, type FindState } from "../find/query.ts";
import type { TeamBacklogModel } from "../process/model.ts";
import type { PersonSection, Section, TimelineModel, TimelineRow } from "./types.ts";

type Model = Pick<
  TimelineModel,
  "scope" | "sections" | "personSections" | "typeOrder" | "addedFields"
>;

/** What is around a row: Whole team's person, the section, and the item around a Task or pull request row. */
export interface TimelineRowPath {
  person?: string;
  section: Section["id"];
  parent?: string;
}

export interface TimelineFind {
  /** Row ids. A person's rows carry the person in their id, so the same item under two people is two matches. */
  hits: ReadonlySet<string>;
  /**
   * The hits, the items around them and the sections (`sectionToken`) that hold them: everything else fades. With
   * filters, also the pull request rows of a hit item, which are no match themselves (062/FR-003).
   */
  lit: ReadonlySet<string>;
  /** The hits from the top, closed and folded ones included: Up and Down walk them. */
  targets: readonly { token: string }[];
  /** Nothing has the words typed: the hits have similar ones. */
  similar: boolean;
}

export const sectionToken = (person: string | undefined, section: Section["id"]): string =>
  `section:${person ?? ""}:${section}`;

type RowText = Pick<TimelineRow, "id" | "label" | "values">;

/** The people drawn: Whole team's, else none (Mine draws the sections alone). */
function people(model: Model): readonly PersonSection[] {
  return model.scope === "team" ? model.personSections : [];
}

interface Found {
  row: RowText;
  /** A work item's own row: the person's name finds it. */
  item: boolean;
  path: TimelineRowPath;
  name: string | undefined;
  /** The item row around a Task or pull request row. */
  parent?: RowText;
}

/** Every row of the page from the top: each item's row, then its pull requests and Tasks, open or not. */
function* walkRows(model: Model): Generator<Found> {
  const persons = people(model);
  const groups: { person?: PersonSection; sections: Section[] }[] = persons.length
    ? persons.map((person) => ({ person, sections: person.sections }))
    : [{ sections: model.sections }];
  for (const { person, sections } of groups) {
    for (const section of sections) {
      const path: TimelineRowPath = {
        ...(person ? { person: person.id } : {}),
        section: section.id,
      };
      for (const row of section.rows) {
        yield { row, item: row.kind === "item", path, name: person?.name };
        for (const child of row.children ?? row.inside ?? [])
          yield {
            row: child,
            item: false,
            path: { ...path, parent: row.id },
            name: undefined,
            parent: row,
          };
      }
    }
  }
}

/** The row's own badge, and the Task a pull request row names: a Task with a pull request has no row of its own. */
function findable({ row, item, name }: Found): Findable {
  const { ref, title, linkedRef, subtitle, hover } = row.label;
  return {
    ids: [ref.id, linkedRef?.id],
    texts: [title, hover?.assignee?.name, linkedRef && subtitle, item ? name : undefined],
  };
}

/**
 * The work item a row stands for, as the filters see it: an item or Task row its own, a pull request row that names a
 * Task that Task. Undefined for any other pull request row.
 */
function standsFor({ label, values }: RowText): (Filterable & { id: number }) | undefined {
  const ref = label.ref.kind === "item" ? label.ref : label.linkedRef;
  return ref?.kind === "item" ? { ...values, id: ref.id, type: ref.type.name } : undefined;
}

/**
 * Undefined: not searching (under 2 characters and no filter). A match needs the text and to pass the filters. While
 * filtered, a pull request row that names no Task takes the values of its item: lit with it, a match only when the
 * text finds it; one with no item (a review) fades.
 */
export function findRows(
  model: Model,
  state: Pick<FindState, "text" | "filters">,
  typesWith?: TypesWith,
): TimelineFind | undefined {
  const text = searchFor(state.text, [...walkRows(model)].map(findable));
  const filters = appliedFilters(state.filters, model.addedFields);
  const filtering = filters.some(isFiltering);
  if (!text && !filtering) return undefined;
  const types = withFieldTypes(typesWith, model.addedFields);
  const passes = (value: Filterable): boolean => !filtering || passesFilters(value, filters, types);
  const hits = new Set<string>();
  const lit = new Set<string>();
  for (const found of walkRows(model)) {
    const { row, path, parent } = found;
    const own = standsFor(row);
    let hit: boolean;
    if (own || !filtering) {
      hit = (!text || text.matches(findable(found))) && (!own || passes(own));
    } else {
      const item = parent && standsFor(parent);
      if (!item) continue;
      // Its item comes before it, so the hits hold it already.
      if (hits.has(parent.id)) lit.add(row.id);
      hit = text !== undefined && text.matches(findable(found)) && passes(item);
    }
    if (!hit) continue;
    hits.add(row.id);
    lit.add(row.id);
    lit.add(sectionToken(path.person, path.section));
    if (path.parent) lit.add(path.parent);
  }
  const targets = [...hits].map((token) => ({ token }));
  return { hits, lit, targets, similar: text?.similar ?? false };
}

/** The work items of the page's rows, open or not, each once: one under two people is one work item. */
function workItems(model: Model): (Filterable & { id: number })[] {
  const items = new Map<number, Filterable & { id: number }>();
  for (const { row } of walkRows(model)) {
    const item = standsFor(row);
    if (item && !items.has(item.id)) items.set(item.id, item);
  }
  return [...items.values()];
}

/** Examples for the filter bar, from the page's own item rows. */
export const findExamples = (model: Model): string[] =>
  searchExamples(
    [...walkRows(model)].flatMap(({ row: { label }, item, name }) =>
      item && label.ref.kind === "item"
        ? [{ id: label.ref.id, title: label.title, person: label.hover?.assignee?.name ?? name }]
        : [],
    ),
  );

/** The types of the page's work items, open or not, each once: for the tiles of the Type values. */
export function findTypes(model: Model) {
  const types = new Map<string, Extract<TimelineRow["label"]["ref"], { kind: "item" }>["type"]>();
  for (const { row } of walkRows(model)) {
    const ref = row.label.ref.kind === "item" ? row.label.ref : row.label.linkedRef;
    if (ref?.kind === "item") types.set(ref.type.name, ref.type);
  }
  return [...types.values()];
}

/** The properties of 062/FR-002, in its order: none without a work item. */
export function findProperties(model: Model): PropertyId[] {
  if (!workItems(model).length) return [];
  return ["type", "tags", ...(model.addedFields ?? []).map((f) => fieldProperty(f.ref))];
}

/**
 * The values of one property, each with how many work items of the page have it, whatever is filtered or typed
 * (062/FR-004, FR-005). The ticked ones are listed at 0 too.
 */
export function findValues(
  model: Model,
  property: PropertyId,
  ticked: readonly string[] = [],
  typesWith?: TypesWith,
): PropertyValues {
  return propertyValues(workItems(model), property, {
    order: property === "type" ? model.typeOrder : fieldOrder(model.addedFields, property),
    ticked,
    typesWith: withFieldTypes(typesWith, model.addedFields),
  });
}

/**
 * The types of the backlogs from the top level down, each once. A level is counted from the task level up, so that
 * the levels of two processes line up.
 */
export function typesByLevel(backlogs: Iterable<TeamBacklogModel | undefined>): string[] {
  const heights = new Map<string, number>();
  for (const backlog of backlogs) {
    const portfolios = backlog?.levels.filter((l) => l.kind === "portfolio") ?? [];
    for (const level of backlog?.levels ?? []) {
      // `levels` has the portfolio levels highest first.
      const height =
        level.kind === "task"
          ? 0
          : level.kind === "requirement"
            ? 1
            : 1 + portfolios.length - portfolios.indexOf(level);
      for (const type of level.types)
        heights.set(type, Math.max(heights.get(type) ?? height, height));
    }
  }
  return [...heights.keys()].sort((a, b) => heights.get(b)! - heights.get(a)!);
}

/** Where the row is; the first place when it is drawn twice. Undefined when the page does not hold it. */
export function pathTo(model: Model, id: string): TimelineRowPath | undefined {
  for (const { row, path } of walkRows(model)) if (row.id === id) return path;
  return undefined;
}
