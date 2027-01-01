// The values a property lists, with their counts and order (062/FR-004 to FR-006), and what a property in use
// reads (FR-017). Pure.
import { dayToIso } from "../planner/dates";
import {
  hasNone,
  itemValues,
  rangeReversed,
  typeHas,
  type Filter,
  type Filterable,
  type PropertyId,
  type PropertyKind,
  type TypesWith,
} from "./filters";
import { plain } from "./query";

/** With more values than this, a list has a search box (FR-006). */
export const LONG_LIST = 10;

export interface ValueRow {
  key: string;
  label: string;
  /** How many items have it, whatever is filtered or typed (FR-004). */
  count: number;
  /** The sign-in name, set only when two rows have the same name. */
  detail?: string;
}

export interface PropertyValues {
  rows: ValueRow[];
  /** Items with no value whose type has the property; undefined for a property with no "None". */
  none?: number;
}

export interface ValueOptions {
  /**
   * The order of the keys: types by backlog level from the top, states by workflow (`workflowOrder`), badges
   * worst first, a picklist's own. Keys not listed come last, by name. Without it: numbers from the lowest,
   * all else by name.
   */
  order?: readonly string[] | undefined;
  /** Labels by key, where the key or the item's name is not what is shown (badges, a value at 0). */
  labels?: ReadonlyMap<string, string> | undefined;
  /** The ticked keys: listed at 0 when no item has them any more. */
  ticked?: readonly string[] | undefined;
  typesWith?: TypesWith | undefined;
}

const byName = (a: string, b: string): number =>
  a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });

export function propertyValues(
  items: Iterable<Filterable>,
  property: PropertyId,
  { order, labels, ticked = [], typesWith = {} }: ValueOptions = {},
): PropertyValues {
  const found = new Map<string, { name: string; signIn?: string | undefined; count: number }>();
  let none = 0;
  let numbers = property === "effort";
  for (const item of items) {
    const values = itemValues(item, property);
    if (!values.length && typeHas(item, property, typesWith)) none++;
    if (property.startsWith("field:"))
      numbers ||= typeof item.fields?.[property.slice("field:".length)] === "number";
    for (const { key, name, signIn } of values) {
      const row = found.get(key);
      if (row) row.count++;
      else found.set(key, { name, signIn, count: 1 });
    }
  }
  for (const key of ticked) if (!found.has(key)) found.set(key, { name: key, count: 0 });

  const named = new Map<string, number>();
  const rows = [...found].map(([key, { name, signIn, count }]) => {
    const label = labels?.get(key) ?? name;
    named.set(plain(label), (named.get(plain(label)) ?? 0) + 1);
    return { key, label, count, signIn };
  });
  const place = (key: string): number => {
    const at = order?.indexOf(key) ?? -1;
    return at < 0 ? Infinity : at;
  };
  rows.sort(
    (a, b) =>
      (place(a.key) === place(b.key) ? 0 : place(a.key) - place(b.key)) ||
      (numbers ? Number(a.key) - Number(b.key) : byName(a.label, b.label)) ||
      byName(a.key, b.key),
  );
  return {
    rows: rows.map(({ signIn, ...row }) =>
      signIn && named.get(plain(row.label))! > 1 ? { ...row, detail: signIn } : row,
    ),
    ...(hasNone(property) ? { none } : {}),
  };
}

/**
 * One order from the state lists of several types, each in its process's order: a state a later list adds goes
 * after the one before it there.
 */
export function workflowOrder(lists: Iterable<readonly string[]>): string[] {
  const order: string[] = [];
  for (const list of lists) {
    let at = 0;
    for (const state of list) {
      const index = order.indexOf(state);
      if (index < 0) order.splice(at++, 0, state);
      else at = index + 1;
    }
  }
  return order;
}

/** The values ticked when the list opened first, each part in its own order (FR-006). */
export function tickedFirst(
  rows: readonly ValueRow[],
  tickedAtOpen: readonly string[],
): ValueRow[] {
  const first = new Set(tickedAtOpen);
  return [...rows.filter((r) => first.has(r.key)), ...rows.filter((r) => !first.has(r.key))];
}

/** The rows the list's search box leaves, ignoring capitals and accents. */
export function searchValues(rows: readonly ValueRow[], query: string): ValueRow[] {
  const wanted = plain(query.trim());
  return rows.filter(
    (r) => plain(r.label).includes(wanted) || (r.detail && plain(r.detail).includes(wanted)),
  );
}

const dayText = (day: number): string =>
  new Date(`${dayToIso(day)}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

/** The range as a row writes it ("5–8", "from 5"); undefined without one that applies. */
function rangeText(filter: Filter, kind: PropertyKind): string | undefined {
  const { from, to } = filter;
  if (rangeReversed(filter) || (from === undefined && to === undefined)) return undefined;
  const text = kind === "date" ? dayText : String;
  if (from === undefined) return kind === "date" ? `until ${text(to!)}` : `to ${text(to!)}`;
  if (to === undefined) return `from ${text(from)}`;
  // Days hold spaces of their own: the dash gets them too.
  return `${text(from)}${kind === "date" ? " – " : "–"}${text(to)}`;
}

export interface FilterText {
  /** Two values at most. */
  text: string;
  /** How many more there are; it is shown apart, so it is never cut. */
  more: number;
  /** All of them, for the row's tooltip. */
  full: string;
}

/**
 * What a property in use reads (FR-017). `rows` give the labels and the order. Undefined when the filter narrows
 * nothing.
 */
export function filterText(
  kind: PropertyKind,
  filter: Filter,
  rows: readonly ValueRow[],
): FilterText | undefined {
  const ticked = new Set(filter.values);
  const listed = rows.filter((r) => ticked.has(r.key));
  const known = new Set(listed.map((r) => r.key));
  const range = rangeText(filter, kind);
  const parts = [
    ...listed.map((r) => (r.detail ? `${r.label} (${r.detail})` : r.label)),
    ...filter.values.filter((key) => !known.has(key)),
    ...(range ? [range] : []),
    ...(filter.none ? ["None"] : []),
  ];
  if (!parts.length) return undefined;
  return {
    text: parts.slice(0, 2).join(", "),
    more: Math.max(0, parts.length - 2),
    full: parts.join(", "),
  };
}
