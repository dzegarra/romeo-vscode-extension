// The FilterBar of its stories and tests, over the state a board would hold.
import { useState } from "react";
import type { FilterFieldsMessage } from "../../../core/find/filterFields.ts";
import { changeFilter, type Filter, type PropertyId } from "../../../core/find/filters.ts";
import type { FindState } from "../../../core/find/query.ts";
import { Avatar } from "../Avatar/Avatar.tsx";
import { StateMarker } from "../StateMarker/StateMarker.tsx";
import { TypeMarker } from "../TypeMarker/TypeMarker.tsx";
import type { SearchResult } from "../SearchField/SearchMatches.tsx";
import { FilterBar } from "./FilterBar.tsx";
import { NO_MORE, PROPERTIES, STATES, TYPES, values } from "./filterFixtures.stories.ts";
import type { FilterProperty, FilterView } from "./FilterList.tsx";

function lead(property: PropertyId, key: string) {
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

export interface BarProps {
  text?: string;
  filters?: readonly Filter[];
  focus?: FindState["focus"];
  result?: SearchResult;
  view?: FilterView;
  properties?: readonly FilterProperty[];
  disabled?: boolean;
  examples?: readonly string[];
  /** No item has a value of any property. */
  empty?: boolean;
  /** What More filters… offers; undefined: still being read. */
  fields?: Pick<FilterFieldsMessage, "state" | "offered">;
  /** The tooltip of what is filtered is drawn open. */
  tipOpen?: boolean;
  /** Told of each action (tests). */
  onAction?: (action: "next" | "previous" | "escape" | "clear") => void;
}

/** The bar in a header's place, over one state, as a board wires it. */
export function Bar({
  text: initialText = "",
  filters: initial = [],
  focus: initialFocus,
  result,
  view: initialView,
  properties = PROPERTIES,
  disabled,
  examples,
  empty,
  fields,
  tipOpen,
  onAction,
}: BarProps) {
  const [text, setText] = useState(initialText);
  const [filters, setFilters] = useState<readonly Filter[]>(initial);
  const [focus, setFocus] = useState(initialFocus);
  const [view, setView] = useState<FilterView | null>(initialView ?? null);
  const searching = text.length > 1 || filters.length > 0 || focus !== undefined;
  return (
    <div style={{ display: "flex" }}>
      <FilterBar
        value={text}
        onChange={setText}
        onClear={() => {
          onAction?.("clear");
          setText("");
          setFilters([]);
          setFocus(undefined);
        }}
        onEscape={() => {
          onAction?.("escape");
          if (text) setText("");
          else setFocus(undefined);
        }}
        onNext={() => onAction?.("next")}
        onPrevious={() => onAction?.("previous")}
        result={searching ? result : undefined}
        focus={focus}
        properties={properties}
        filters={filters}
        values={empty ? () => ({ rows: [] }) : values}
        onFilterChange={(property: PropertyId, change) =>
          setFilters((old) => changeFilter(old, property, change))
        }
        onFilterClear={(property) =>
          setFilters((old) => old.filter((f) => f.property !== property))
        }
        more={{ ...NO_MORE, fields }}
        lead={lead}
        view={view}
        onViewChange={setView}
        {...(tipOpen ? { tipOpen } : {})}
        {...(examples ? { examples } : {})}
        {...(disabled ? { disabled } : {})}
      />
    </div>
  );
}
