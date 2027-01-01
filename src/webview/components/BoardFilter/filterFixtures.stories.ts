// Generic data of the BoardFilter and FilterChips stories and tests.
import type { PropertyId } from "../../../core/find/filters.ts";
import type { PropertyValues, ValueRow } from "../../../core/find/filterValues.ts";
import type { Category } from "../types.ts";
import type { FilterProperty } from "./BoardFilter.tsx";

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
