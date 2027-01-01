// The button and the chip row of the BoardFilter and FilterChips stories, over the state a board would hold.
import { useRef, useState } from "react";
import { changeFilter, type Filter, type PropertyId } from "../../../core/find/filters.ts";
import { FilterChips } from "../FilterChips/FilterChips.tsx";
import { Avatar } from "../Avatar/Avatar.tsx";
import { StateMarker } from "../StateMarker/StateMarker.tsx";
import { TypeMarker } from "../TypeMarker/TypeMarker.tsx";
import { BoardFilter, type FilterProperty, type FilterView } from "./BoardFilter.tsx";
import { PROPERTIES, STATES, TYPES, values } from "./filterFixtures.stories.ts";

export function lead(property: PropertyId, key: string) {
  if (property === "type") {
    const [color, icon] = TYPES[key] ?? ["#888888", ""];
    return <TypeMarker type={{ name: key, color, icon }} size="sm" />;
  }
  if (property === "state") {
    const [category, color] = STATES[key] ?? ["Unknown"];
    return (
      <StateMarker
        state={{ name: key, category, ...(color ? { color } : {}) }}
        ringOnly
        size="sm"
      />
    );
  }
  if (property === "assignee")
    return (
      <Avatar
        name={values("assignee").rows.find((r) => r.key === key)?.label}
        size="sm"
        card={false}
      />
    );
  return undefined;
}

export interface BoardProps {
  filters?: readonly Filter[];
  view?: FilterView;
  properties?: readonly FilterProperty[];
  disabled?: boolean;
  /** No item has a value of any property. */
  empty?: boolean;
  /** Only the chip row, with its button beside it for the focus. */
  chips?: boolean;
}

/** The button and the chip row over one state, as a board wires them. */
export function Board({
  filters: initial = [],
  view: initialView,
  properties = PROPERTIES,
  disabled,
  empty,
  chips = true,
}: BoardProps) {
  const [filters, setFilters] = useState<readonly Filter[]>(initial);
  const [view, setView] = useState<FilterView | null>(initialView ?? null);
  const button = useRef<HTMLButtonElement>(null);
  const read = empty ? () => ({ rows: [] }) : values;
  const clear = (property: PropertyId) =>
    setFilters((old) => old.filter((f) => f.property !== property));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
      <div>
        <BoardFilter
          ref={button}
          properties={properties}
          filters={filters}
          values={read}
          onChange={(property, change) => setFilters((old) => changeFilter(old, property, change))}
          onClear={clear}
          lead={lead}
          view={view}
          onViewChange={setView}
          {...(disabled ? { disabled } : {})}
        />
      </div>
      {chips && (
        <FilterChips
          properties={properties}
          filters={filters}
          values={read}
          onOpen={setView}
          onRemove={clear}
          onClearAll={() => setFilters([])}
          filterButton={button}
        />
      )}
    </div>
  );
}
