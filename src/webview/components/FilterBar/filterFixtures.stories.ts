// Generic data of the FilterBar stories and tests, and of the headers' stories. stories.
import type { PropertyId } from "../../../core/find/filters.ts";
import type { PropertyValues, ValueRow } from "../../../core/find/filterValues.ts";
import type { Category } from "../types.ts";
import type { FilterField } from "../../../core/find/filters.ts";
import { parseDay } from "../../../core/planner/dates.ts";
import type { FilterMore, FilterProperty } from "./FilterList.tsx";

export const PROPERTIES: readonly FilterProperty[] = [
  { id: "type", name: "Type", kind: "values" },
  { id: "state", name: "State", kind: "values" },
  { id: "tags", name: "Tags", kind: "values" },
  { id: "badges", name: "Badges", kind: "values" },
  { id: "assignee", name: "Assignee", kind: "values" },
  { id: "effort", name: "Effort", kind: "number" },
];

const rows = (list: readonly (readonly [string, number, string?])[]): ValueRow[] =>
  list.map(([label, count, key = label]) => ({ key, label, count }));

const VALUES: Partial<Record<PropertyId, PropertyValues>> = {
  type: {
    rows: rows([
      ["Epic", 4],
      ["Feature", 11],
      ["Product Backlog Item", 38],
      ["Bug", 9],
    ]),
  },
  state: {
    rows: rows([
      ["New", 16],
      ["Approved", 12],
      ["Committed", 19],
      ["Done", 14],
      ["On hold", 1],
    ]),
  },
  tags: {
    rows: rows([
      ["accessibility", 3],
      ["api", 21],
      ["billing", 7],
      ["checkout", 0],
      ["customer request", 12],
      ["data", 5],
      ["design", 9],
      ["docs", 2],
      ["login", 6],
      ["performance", 4],
      ["reports", 8],
      ["search", 3],
      ["web", 14],
    ]),
    none: 18,
  },
  badges: {
    rows: rows([
      ["late", 4],
      ["sprint", 2],
      ["same", 7],
      ["noSprint", 12],
    ]),
  },
  assignee: {
    rows: [
      ...rows([
        ["You", 8],
        ["User 2", 12],
        ["User 3", 5],
      ]),
      { key: "u4", label: "User 4", count: 6, detail: "user4@example-org" },
      { key: "u5", label: "User 4", count: 2, detail: "u4.ext@example-org" },
    ],
    none: 4,
  },
  effort: {
    rows: rows([
      ["1", 3],
      ["2", 9],
      ["3", 14],
      ["5", 11],
      ["8", 6],
      ["13", 2],
    ]),
    none: 7,
  },
};

export const values = (property: PropertyId): PropertyValues => VALUES[property] ?? { rows: [] };

/** More filters… with nothing asked of a host. */
export const NO_MORE: FilterMore = {
  fields: undefined,
  onAdd: () => undefined,
  onRemove: () => undefined,
  onRetry: () => undefined,
};

const field = (
  ref: string,
  name: string,
  typeName: string,
  kind: FilterField["kind"] = "values",
): FilterField => ({ ref, name, typeName, kind, types: ["Bug"] });

/** What a host offers in More filters…. */
export const OFFERED: FilterField[] = [
  field("System.AreaPath", "Area Path", "Area"),
  field("Custom.Blocked", "Blocked", "Yes/No"),
  field("Custom.Value", "Business Value", "Number", "number"),
  field("System.IterationPath", "Iteration Path", "Iteration"),
  field("Custom.Priority", "Priority (Custom.Priority)", "Number", "number"),
  field("Vendor.Common.Priority", "Priority (Vendor.Common.Priority)", "Number", "number"),
  field("Custom.Reviewer", "Reviewer", "Person"),
  field("Custom.Severity", "Severity", "Picklist"),
  field("Custom.Start", "Start Date", "Date", "date"),
  field("Custom.Target", "Target Date", "Date", "date"),
  field("Custom.Area", "Value Area", "Picklist"),
];

const added = (
  ref: string,
  name: string,
  kind: FilterProperty["kind"] = "values",
  state: NonNullable<FilterProperty["state"]> = "ready",
): FilterProperty => ({ id: `field:${ref}`, name, kind, state });

export const ADDED: readonly FilterProperty[] = [
  added("Priority", "Priority"),
  added("Blocked", "Blocked"),
  added("Target", "Target Date", "date"),
];
export const LONG_NAMED = added("Score", "Customer satisfaction score");
export const UNREAD: readonly FilterProperty[] = [
  added("Priority", "Priority", "values", "reading"),
  added("Severity", "Severity", "values", "failed"),
];
/** A day of the date range stories. */
export const day = (iso: string): number => parseDay(iso)!;

Object.assign(VALUES, {
  "field:Priority": {
    rows: rows([
      ["1", 6],
      ["2", 31],
      ["3", 12],
      ["4", 2],
    ]),
    none: 11,
  },
  "field:Blocked": {
    rows: rows([
      ["Yes", 3],
      ["No", 48],
    ]),
    none: 11,
  },
  "field:Target": { rows: [], none: 23 },
  "field:Score": {
    rows: rows([
      ["You", 2],
      ["User 2", 4],
      ["User 3", 1],
    ]),
    none: 3,
  },
} satisfies Partial<Record<PropertyId, PropertyValues>>);

export const TYPES: Record<string, [string, string]> = {
  Epic: ["#E06C00", "icon_crown"],
  Feature: ["#773B93", "icon_trophy"],
  "Product Backlog Item": ["#009CCC", "icon_list"],
  Bug: ["#CC293D", "icon_insect"],
};
export const STATES: Record<string, [Category, string?]> = {
  New: ["Proposed", "#b2b2b2"],
  Approved: ["Proposed", "#b2b2b2"],
  Committed: ["InProgress", "#007acc"],
  Done: ["Completed", "#339933"],
  "On hold": ["Unknown"],
};
