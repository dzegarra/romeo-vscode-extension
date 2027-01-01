// The filters of a board's header (062/FR-001 to FR-005, FR-019 to FR-022): what `FilterBar` offers, what is open,
// More filters… (its messages with the host) and the one read a list may need (FR-026). Shared by the boards; each
// says what its properties and values are.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type {
  AddedField,
  FilterFieldsMessage,
  FilterFieldsRequest,
} from "../../core/find/filterFields.ts";
import {
  fieldProperty,
  valuesOf,
  type Filter,
  type FilterField,
  type PropertyId,
} from "../../core/find/filters.ts";
import type { PropertyValues } from "../../core/find/filterValues.ts";
import { includesName } from "../../core/process/names.ts";
import { Avatar } from "../components/Avatar/Avatar.tsx";
import type {
  FilterMore,
  FilterProperty,
  FilterView,
} from "../components/FilterBar/FilterList.tsx";
import { StateMarker } from "../components/StateMarker/StateMarker.tsx";
import { TypeMarker } from "../components/TypeMarker/TypeMarker.tsx";
import type { Category, TypeInfo } from "../components/types.ts";
import { useHostMessages } from "../vscode.ts";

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
  /** What to type in the bar, from the board's own work items. */
  examples: readonly string[];
  view: FilterView | null;
  setView: (view: FilterView | null) => void;
  more: FilterMore;
}

interface Options<B> {
  filters: readonly Filter[];
  /** What the values come from; none while there is no board. */
  board: B | undefined;
  /** The board's find module: module functions, the same at every render. */
  findProperties: (board: B, filtered: readonly PropertyId[]) => readonly PropertyId[];
  findValues: (board: B, property: PropertyId, ticked: readonly string[]) => PropertyValues;
  findExamples: (board: B) => readonly string[];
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
  /** The fields added with More filters…, as the host sends them with the model. */
  addedFields?: readonly AddedField[] | undefined;
  /** Sends the messages of More filters… to the host. */
  post: (message: FilterFieldsRequest) => void;
  /** Given while the types that have Effort are not read: called once a list or a saved "None" needs them. */
  readTypes?: (() => void) | undefined;
}

/** A field whose types are not known yet (being read, or not read) is not left out. */
const onSomeType = (field: FilterField, drawn: readonly string[]): boolean =>
  !field.types.length || field.types.some((type) => includesName(drawn, type));

export function useFilters<B>({
  filters,
  board,
  findProperties,
  findValues,
  findExamples,
  types,
  items,
  readTypes,
  addedFields,
  post,
}: Options<B>): Filters {
  const [view, setView] = useState<FilterView | null>(null);

  const [fields, setFields] = useState<FilterFieldsMessage>();
  // The types on the board, for the fields it can list (FR-002, FR-019): worked out only once there is a field.
  const withFields = Boolean(addedFields?.length || fields?.offered.length);
  const drawnTypes = useMemo(
    () => (board && withFields ? findValues(board, "type", []).rows.map((row) => row.key) : []),
    [board, withFields, findValues],
  );
  const properties = useMemo(
    () =>
      board
        ? findProperties(
            board,
            filters.map((f) => f.property),
          )
            .filter((id) => {
              const field = addedFields?.find((f) => fieldProperty(f.ref) === id);
              return (
                !field || onSomeType(field, drawnTypes) || filters.some((f) => f.property === id)
              );
            })
            .map((id): FilterProperty => {
              const field = addedFields?.find((f) => fieldProperty(f.ref) === id);
              return field
                ? { id, name: field.name, kind: field.kind, state: field.state }
                : { id, ...PROPERTIES[id]! };
            })
        : [],
    [board, filters, findProperties, addedFields, drawnTypes],
  );
  const examples = useMemo(() => (board ? findExamples(board) : []), [board, findExamples]);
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
    // A person field's values, as assignees are drawn.
    const field = addedFields?.find((f) => fieldProperty(f.ref) === property);
    if (field?.typeName === "Person")
      return (
        <Avatar
          name={values(property).rows.find((row) => row.key === key)?.label}
          size="sm"
          card={false}
        />
      );
    return undefined;
  };

  useHostMessages(
    useCallback((data: unknown) => {
      const message = data as FilterFieldsMessage | undefined;
      if (message?.type === "filterFields") setFields(message);
    }, []),
  );
  // Asked each time More filters… opens; a recreated page that opens on it asks again.
  const inMore = view === "more";
  useEffect(() => {
    if (inMore) post({ type: "filterFields" });
    // Once per opening: `post` is a new function at every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inMore]);
  const offered = useMemo(
    () => fields && { ...fields, offered: fields.offered.filter((f) => onSomeType(f, drawnTypes)) },
    [fields, drawnTypes],
  );
  const more: FilterMore = {
    fields: offered,
    onAdd: (ref) => post({ type: "addFilterField", ref }),
    onRemove: (ref) => post({ type: "removeFilterField", ref }),
    onRetry: () => post({ type: "filterFields" }),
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

  return { properties, values, lead, examples, view, setView, more };
}
