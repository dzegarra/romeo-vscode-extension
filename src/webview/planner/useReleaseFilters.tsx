// The filters of the Release planner's header (062/FR-001 to FR-005): what `BoardFilter` and `FilterChips` offer for
// the board of `useReleaseFind`, which property is open, and the one read a list may need (FR-026).
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { PropertyId } from "../../core/find/filters.ts";
import { valuesOf } from "../../core/find/filters.ts";
import type { PropertyValues } from "../../core/find/filterValues.ts";
import { findProperties, findValues } from "../../core/planner/find.ts";
import { Avatar } from "../components/Avatar/Avatar.tsx";
import type { FilterProperty, FilterView } from "../components/BoardFilter/BoardFilter.tsx";
import { StateMarker } from "../components/StateMarker/StateMarker.tsx";
import { TypeMarker } from "../components/TypeMarker/TypeMarker.tsx";
import type { PlanSnapshot, PlannerMessage } from "../plannerProtocol.ts";
import { vsCodeApi } from "../vscode.ts";
import type { ReleaseFind } from "./useReleaseFind.ts";

const PROPERTIES: Partial<Record<PropertyId, Omit<FilterProperty, "id">>> = {
  type: { name: "Type", kind: "values" },
  state: { name: "State", kind: "values" },
  tags: { name: "Tags", kind: "values" },
  badges: { name: "Badges", kind: "values" },
  assignee: { name: "Assignee", kind: "values" },
  effort: { name: "Effort", kind: "number" },
};

export interface ReleaseFilters {
  /** What some item of the board can have; none without an item. */
  properties: FilterProperty[];
  /** Worked out when asked, and kept while the board is the same. */
  values: (property: PropertyId) => PropertyValues;
  lead: (property: PropertyId, key: string) => ReactNode;
  view: FilterView | null;
  setView: (view: FilterView | null) => void;
}

export function useReleaseFilters(
  { board, find }: ReleaseFind,
  plan: PlanSnapshot | undefined,
): ReleaseFilters {
  const { filters } = find.state;
  const [view, setView] = useState<FilterView | null>(null);

  const properties = useMemo(
    () =>
      board
        ? findProperties(
            board,
            filters.map((f) => f.property),
          ).map((id) => ({ id, ...PROPERTIES[id]! }))
        : [],
    [board, filters],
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
    [cache, filters],
  );

  const lead = (property: PropertyId, key: string): ReactNode => {
    if (property === "type") {
      const type = plan?.types?.find((t) => t.name === key);
      return type && <TypeMarker type={type} size="sm" />;
    }
    if (property === "state") {
      // The ring takes its shape from the category and its colour from the process: both from an item in the state.
      const item = plan?.items.find((i) => i.state === key);
      if (!item) return undefined;
      const color = plan?.types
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
      const person = plan?.items.find((i) => i.assignee?.key === key)?.assignee;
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

  // Which types have Effort is read only when a list or a saved "None" needs it; the plan then has it.
  const needsTypes =
    plan !== undefined &&
    plan.typesWith === undefined &&
    (view === "effort" || filters.some((f) => f.property === "effort" && f.none));
  useEffect(() => {
    if (needsTypes) vsCodeApi().postMessage({ type: "filterTypesNeeded" } satisfies PlannerMessage);
  }, [needsTypes]);

  return { properties, values, lead, view, setView };
}
