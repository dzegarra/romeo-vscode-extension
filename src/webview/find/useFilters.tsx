// The filters of a board's header (062/FR-001 to FR-005): what `BoardFilter` and `FilterChips` offer, which property
// is open, and the one read a list may need (FR-026). Shared by the boards; each says what its properties and values
// are.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { valuesOf, type Filter, type PropertyId } from "../../core/find/filters.ts";
import type { PropertyValues } from "../../core/find/filterValues.ts";
import { Avatar } from "../components/Avatar/Avatar.tsx";
import type { FilterProperty, FilterView } from "../components/BoardFilter/BoardFilter.tsx";
import { StateMarker } from "../components/StateMarker/StateMarker.tsx";
import { TypeMarker } from "../components/TypeMarker/TypeMarker.tsx";
import type { Category, TypeInfo } from "../components/types.ts";

const PROPERTIES: Partial<Record<PropertyId, Omit<FilterProperty, "id">>> = {
  type: { name: "Type", kind: "values" },
  state: { name: "State", kind: "values" },
  tags: { name: "Tags", kind: "values" },
  badges: { name: "Badges", kind: "values" },
  assignee: { name: "Assignee", kind: "values" },
  effort: { name: "Effort", kind: "number" },
};

export interface Filters {
  /** What some item of the board can have; none without an item. */
  properties: FilterProperty[];
  /** Worked out when asked, and kept while the board is the same. */
  values: (property: PropertyId) => PropertyValues;
  lead: (property: PropertyId, key: string) => ReactNode;
  view: FilterView | null;
  setView: (view: FilterView | null) => void;
}

interface Options<B> {
  filters: readonly Filter[];
  /** What the values come from; none while there is no board. */
  board: B | undefined;
  /** The board's find module: module functions, the same at every render. */
  findProperties: (board: B, filtered: readonly PropertyId[]) => readonly PropertyId[];
  findValues: (board: B, property: PropertyId, ticked: readonly string[]) => PropertyValues;
  /** For the type's tile, and the state's colour. */
  types:
    | readonly (TypeInfo & { states?: readonly { name: string; color?: string }[] })[]
    | undefined;
  /** For a state's category and a person. */
  items?:
    | readonly {
        type: string;
        state?: string;
        category?: Category;
        assignee?: { key: string; name: string; photo?: string };
      }[]
    | undefined;
  /** Given while the types that have Effort are not read: called once a list or a saved "None" needs them. */
  readTypes?: (() => void) | undefined;
}

export function useFilters<B>({
  filters,
  board,
  findProperties,
  findValues,
  types,
  items,
  readTypes,
}: Options<B>): Filters {
  const [view, setView] = useState<FilterView | null>(null);

  const properties = useMemo(
    () =>
      board
        ? findProperties(
            board,
            filters.map((f) => f.property),
          ).map((id) => ({ id, ...PROPERTIES[id]! }))
        : [],
    [board, filters, findProperties],
  );
  const cache = useMemo(() => ({ board, found: new Map<string, PropertyValues>() }), [board]);
  const values = useCallback(
    (property: PropertyId): PropertyValues => {
      if (!cache.board) return { rows: [] };
      const ticked = valuesOf(filters, property);
      const key = JSON.stringify([property, ticked]);
      let found = cache.found.get(key);
      if (!found) cache.found.set(key, (found = findValues(cache.board, property, ticked)));
      return found;
    },
    [cache, filters, findValues],
  );

  const lead = (property: PropertyId, key: string): ReactNode => {
    if (property === "type") {
      const type = types?.find((t) => t.name === key);
      return type && <TypeMarker type={type} size="sm" />;
    }
    if (property === "state") {
      // The ring takes its shape from the category and its colour from the process: both from an item in the state.
      const item = items?.find((i) => i.state === key);
      if (!item?.category) return undefined;
      const color = types
        ?.find((t) => t.name === item.type)
        ?.states?.find((s) => s.name === key)?.color;
      return (
        <StateMarker
          state={{ name: key, category: item.category, ...(color ? { color } : {}) }}
          ringOnly
          size="sm"
        />
      );
    }
    if (property === "assignee") {
      const person = items?.find((i) => i.assignee?.key === key)?.assignee;
      return (
        <Avatar
          name={person?.name}
          {...(person?.photo ? { person: person.photo } : {})}
          size="sm"
          card={false}
        />
      );
    }
    return undefined;
  };

  // Which types have Effort is read only when needed; the board then has it.
  const needsTypes =
    readTypes !== undefined &&
    (view === "effort" || filters.some((f) => f.property === "effort" && f.none));
  useEffect(() => {
    if (needsTypes) readTypes();
    // Once per need: `readTypes` is a new function at every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsTypes]);

  return { properties, values, lead, view, setView };
}
