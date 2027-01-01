// The BoardFilter of its stories and tests, over the state a board would hold.
import { useState } from "react";
import type { FilterFieldsMessage } from "../../../core/find/filterFields.ts";
import { changeFilter, type Filter, type PropertyId } from "../../../core/find/filters.ts";
import { Avatar } from "../Avatar/Avatar.tsx";
import { StateMarker } from "../StateMarker/StateMarker.tsx";
import { TypeMarker } from "../TypeMarker/TypeMarker.tsx";
import { BoardFilter, type FilterProperty, type FilterView } from "./BoardFilter.tsx";
import { NO_MORE, PROPERTIES, STATES, TYPES, values } from "./filterFixtures.stories.ts";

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
  /** What More filters… offers; undefined: still being read. */
  fields?: Pick<FilterFieldsMessage, "state" | "offered">;
  /** The button's tooltip is drawn open. */
  tipOpen?: boolean;
}

/** The button and its panel over one state, as a board wires them. */
export function Board({
  filters: initial = [],
  view: initialView,
  properties = PROPERTIES,
  disabled,
  empty,
  fields,
  tipOpen,
}: BoardProps) {
  const [filters, setFilters] = useState<readonly Filter[]>(initial);
  const [view, setView] = useState<FilterView | null>(initialView ?? null);
  const read = empty ? () => ({ rows: [] }) : values;
  const clear = (property: PropertyId) =>
    setFilters((old) => old.filter((f) => f.property !== property));
  return (
    <div>
      <BoardFilter
        properties={properties}
        filters={filters}
        values={read}
        onChange={(property, change) => setFilters((old) => changeFilter(old, property, change))}
        onClear={clear}
        onClearAll={() => setFilters([])}
        more={{ ...NO_MORE, fields }}
        lead={lead}
        view={view}
        onViewChange={setView}
        {...(tipOpen ? { tipOpen } : {})}
        {...(disabled ? { disabled } : {})}
      />
    </div>
  );
}
