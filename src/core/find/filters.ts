// Whether an item passes the filters of a board (062/FR-007 to FR-009), shared by the three boards. Levels,
// types and fields come from the caller: no name of a process is known here (constitution I). Pure.
import { includesName } from "../process/names";
import type { FindBadge } from "./query";

export type PropertyId =
  | "type"
  | "state"
  | "tags"
  | "badges"
  | "assignee"
  | "effort"
  | `field:${string}`;
export type PropertyKind = "values" | "number" | "date";

export interface Filter {
  property: PropertyId;
  /** Keys of the ticked values. */
  values: string[];
  none?: true;
  /** A number, or a day. */
  from?: number;
  to?: number;
}

/** An added field. */
export interface FilterField {
  ref: string;
  name: string;
  kind: PropertyKind;
  /** A picklist's own order. */
  order?: string[];
  /** The types that have it: "None". */
  types: string[];
  /** What More filters… calls its type: "Number", "Person", "Area"… */
  typeName?: string;
}

export interface PersonValue {
  key: string;
  name: string;
  /** The sign-in name: tells apart two people of one name. */
  signIn?: string;
}

/** On a board's item or row. */
export interface FilterValues {
  state?: string;
  tags?: string[];
  /** By reference name; a date is a day. */
  fields?: Record<string, string | number | PersonValue>;
  /**
   * Added fields the item's type does not have in its own project, though the type of that name has them in
   * another project shown: no "None" for them (FR-007).
   */
  lacks?: string[];
}

export interface Filterable extends FilterValues {
  type: string;
  assignee?: PersonValue;
  effort?: number;
  /** The badges the item matches by (062/FR-013 is the caller's). */
  badges?: readonly FindBadge[];
}

/**
 * The types that have a property, for "None": `effort` and the added fields. A property not listed here is on
 * no type (its fields could not be read), except Tags and Assignee, which every type has.
 */
export type TypesWith = Readonly<Partial<Record<PropertyId, readonly string[]>>>;

export const fieldProperty = (ref: string): PropertyId => `field:${ref}`;

/** Type, State and Badges have no "None" (FR-007). */
export const hasNone = (property: PropertyId): boolean =>
  property !== "type" && property !== "state" && property !== "badges";

/** Whether the item's type has the property, so that "no value" means "None". */
export const typeHas = (item: Filterable, property: PropertyId, typesWith: TypesWith): boolean =>
  property === "tags" ||
  property === "assignee" ||
  (includesName(typesWith[property] ?? [], item.type) &&
    !item.lacks?.some((ref) => fieldProperty(ref) === property));

/** The item's values of a property: key and label. Empty: no value. */
export function itemValues(item: Filterable, property: PropertyId): PersonValue[] {
  const named = (name: string | undefined): PersonValue[] => (name ? [{ key: name, name }] : []);
  switch (property) {
    case "type":
      return named(item.type);
    case "state":
      return named(item.state);
    case "tags": {
      // Tags that differ only in capitals are one value.
      const tags = new Map<string, string>();
      for (const tag of item.tags ?? [])
        if (!tags.has(tag.toLowerCase())) tags.set(tag.toLowerCase(), tag);
      return [...tags].map(([key, name]) => ({ key, name }));
    }
    case "badges":
      return (item.badges ?? []).map((badge) => ({ key: badge, name: badge }));
    case "assignee":
      return item.assignee ? [item.assignee] : [];
    case "effort":
      return item.effort === undefined
        ? []
        : [{ key: String(item.effort), name: String(item.effort) }];
    default: {
      const value = item.fields?.[property.slice("field:".length)];
      if (value === undefined || value === "") return [];
      return typeof value === "object" ? [value] : [{ key: String(value), name: String(value) }];
    }
  }
}

/** The item's number or day, for a range; undefined when it has none. */
function rangeValue(item: Filterable, property: PropertyId): number | undefined {
  if (property === "effort") return item.effort;
  if (!property.startsWith("field:")) return undefined;
  const value = item.fields?.[property.slice("field:".length)];
  return typeof value === "number" ? value : undefined;
}

/** From is after To: the range says so and is not applied. */
export const rangeReversed = ({ from, to }: Pick<Filter, "from" | "to">): boolean =>
  from !== undefined && to !== undefined && from > to;

export const hasRange = (filter: Filter): boolean =>
  (filter.from !== undefined || filter.to !== undefined) && !rangeReversed(filter);

/** Whether the filter narrows anything. */
export const isFiltering = (filter: Filter): boolean =>
  filter.values.length > 0 || filter.none === true || hasRange(filter);

/** The ticked values of a property; none when it has no filter. */
export const valuesOf = (filters: readonly Filter[], property: PropertyId): readonly string[] =>
  filters.find((filter) => filter.property === property)?.values ?? [];

/** Ticks or unticks a value. */
export const toggleValue = (filter: Filter, key: string): Filter => ({
  ...filter,
  values: filter.values.includes(key)
    ? filter.values.filter((value) => value !== key)
    : [...filter.values, key],
});

/** Sets the filter of one property, in its place; one with nothing ticked or set is dropped. */
export function changeFilter(
  filters: readonly Filter[],
  property: PropertyId,
  change: (old: Filter) => Filter,
): Filter[] {
  const at = filters.findIndex((filter) => filter.property === property);
  const next = change(filters[at] ?? { property, values: [] });
  const empty =
    !next.values.length && !next.none && next.from === undefined && next.to === undefined;
  if (at < 0) return empty ? [...filters] : [...filters, next];
  return filters.flatMap((old, i) => (i !== at ? [old] : empty ? [] : [next]));
}

/** One property: its values, its range and its "None" combine with OR. */
function passesOne(item: Filterable, filter: Filter, typesWith: TypesWith): boolean {
  const values = itemValues(item, filter.property);
  if (values.some(({ key }) => filter.values.includes(key))) return true;
  if (hasRange(filter)) {
    const value = rangeValue(item, filter.property);
    if (
      value !== undefined &&
      value >= (filter.from ?? -Infinity) &&
      value <= (filter.to ?? Infinity)
    )
      return true;
  }
  return filter.none === true && !values.length && typeHas(item, filter.property, typesWith);
}

/** The added fields of a board, as far as filtering needs them. */
type Added = readonly {
  ref: string;
  state: "reading" | "ready" | "failed";
  types: readonly string[];
  order?: readonly string[];
}[];

/** The filters that can be applied: one on an added field that is not "ready" fades nothing (FR-022). */
export const appliedFilters = (filters: readonly Filter[], added: Added = []): Filter[] =>
  filters.filter(
    ({ property }) =>
      !property.startsWith("field:") ||
      added.some((f) => f.state === "ready" && fieldProperty(f.ref) === property),
  );

/** `typesWith` with the types of each added field, for its "None". */
export const withFieldTypes = (typesWith: TypesWith = {}, added: Added = []): TypesWith =>
  added.length
    ? {
        ...typesWith,
        ...Object.fromEntries(added.map((f) => [fieldProperty(f.ref), f.types])),
      }
    : typesWith;

/** A picklist field's own order. */
export const fieldOrder = (
  added: Added = [],
  property: PropertyId,
): readonly string[] | undefined => added.find((f) => fieldProperty(f.ref) === property)?.order;

/** Properties combine with AND; with nothing filtering, every item passes. */
export const passesFilters = (
  item: Filterable,
  filters: readonly Filter[],
  typesWith: TypesWith = {},
): boolean => filters.every((filter) => !isFiltering(filter) || passesOne(item, filter, typesWith));
