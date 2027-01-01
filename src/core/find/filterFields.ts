// Which fields More filters… offers, and their kinds (062/FR-019, FR-021). The fields, the types drawn and the
// effort field come from the caller: only `System.*` fields are named here (constitution I). Pure.
import type { FilterField, PropertyKind } from "./filters";
import { workflowOrder } from "./filterValues";

/** The id and the title (the search finds them), and the properties of 062/FR-002 that every project has. */
const LEFT_OUT = new Set(
  [
    "System.Id",
    "System.Title",
    "System.WorkItemType",
    "System.State",
    "System.Tags",
    "System.AssignedTo",
  ].map((ref) => ref.toLowerCase()),
);

/** By the `type` of API-WI-14; a person is a `string` or an `identity`. Long texts and history have none. */
const KINDS: Readonly<Record<string, PropertyKind>> = {
  string: "values",
  picklistString: "values",
  identity: "values",
  boolean: "values",
  treePath: "values",
  integer: "number",
  picklistInteger: "number",
  double: "number",
  picklistDouble: "number",
  dateTime: "date",
};

/** A project's field (API-WI-14). */
export interface SourceField {
  referenceName: string;
  name: string;
  type: string;
  isPicklist?: true;
  isIdentity?: true;
}

/** A field of one type (API-PROCX-20). */
export interface SourceTypeField {
  referenceName: string;
  allowedValues: readonly string[];
}

/** What one project gives; the timeline has one for each project it shows. */
export interface ProjectFieldSource {
  fields: readonly SourceField[];
  /** The types drawn on the board whose fields were read. */
  types: readonly { name: string; fields: readonly SourceTypeField[] }[];
  /** The effort field, only on a board that lists Effort itself: the timeline offers it here. */
  effortRef?: string | undefined;
}

function typeName({ referenceName, type, isPicklist, isIdentity }: SourceField): string {
  if (type === "identity" || isIdentity) return "Person";
  if (isPicklist || type.startsWith("picklist")) return "Picklist";
  if (type === "boolean") return "Yes/No";
  if (type === "dateTime") return "Date";
  if (type === "treePath")
    return referenceName.toLowerCase() === "system.iterationpath" ? "Iteration" : "Area";
  return KINDS[type] === "number" ? "Number" : "Text";
}

const byName = (a: string, b: string): number =>
  a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });

/**
 * Every field of the drawn types that can be filtered by, added or not, by name; two of one name show their
 * reference name. A field of several projects is listed once.
 */
export function filterFields(projects: readonly ProjectFieldSource[]): FilterField[] {
  const found = new Map<string, { field: FilterField; lists: string[][] }>();
  for (const { fields, types, effortRef } of projects) {
    const known = new Map(fields.map((f) => [f.referenceName.toLowerCase(), f]));
    for (const type of types) {
      for (const { referenceName, allowedValues } of type.fields) {
        const ref = referenceName.toLowerCase();
        const field = known.get(ref);
        const kind = field && KINDS[field.type];
        if (!field || !kind || LEFT_OUT.has(ref) || ref === effortRef?.toLowerCase()) continue;
        let row = found.get(ref);
        if (!row) {
          row = {
            field: {
              ref: field.referenceName,
              name: field.name,
              kind,
              types: [],
              typeName: typeName(field),
            },
            lists: [],
          };
          found.set(ref, row);
        }
        if (!row.field.types.includes(type.name)) row.field.types.push(type.name);
        // Area and iteration are trees and yes/no has no list: only text and numbers have an order of their own.
        if (kind !== "date" && field.type !== "treePath" && allowedValues.length)
          row.lists.push([...allowedValues]);
        // Yes before No, not by name.
        if (field.type === "boolean") row.lists.push(["Yes", "No"]);
      }
    }
  }

  const named = new Map<string, number>();
  for (const { field } of found.values()) {
    const name = field.name.toLowerCase();
    named.set(name, (named.get(name) ?? 0) + 1);
  }
  return [...found.values()]
    .map(({ field, lists }) => ({
      ...field,
      name: named.get(field.name.toLowerCase())! > 1 ? `${field.name} (${field.ref})` : field.name,
      ...(lists.length ? { order: workflowOrder(lists) } : {}),
    }))
    .sort((a, b) => byName(a.name, b.name) || byName(a.ref, b.ref));
}

/** What the list of More filters… shows: the fields not added yet. */
export function offeredFields(
  fields: readonly FilterField[],
  added: readonly string[],
): FilterField[] {
  const has = new Set(added.map((ref) => ref.toLowerCase()));
  return fields.filter((f) => !has.has(f.ref.toLowerCase()));
}

/** An added field as the three boards get it with their model; nothing is filtered by it until "ready" (FR-022). */
export type AddedField = FilterField & { state: "reading" | "ready" | "failed" };

/** Page → host, the same on the three boards (062 plan "Messages"). */
export type FilterFieldsRequest =
  /** More filters… was opened, or Retry. */
  | { type: "filterFields" }
  | { type: "addFilterField"; ref: string }
  | { type: "removeFilterField"; ref: string };

/** Host → page: what More filters… offers. */
export interface FilterFieldsMessage {
  type: "filterFields";
  state: "loading" | "ready" | "failed";
  offered: FilterField[];
}
