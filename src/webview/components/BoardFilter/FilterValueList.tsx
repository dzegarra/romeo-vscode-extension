import { useState, type ReactNode } from "react";
import {
  rangeReversed,
  toggleValue,
  type Filter,
  type PropertyId,
} from "../../../core/find/filters.ts";
import {
  LONG_LIST,
  searchValues,
  tickedFirst,
  type PropertyValues,
  type ValueRow,
} from "../../../core/find/filterValues.ts";
import { dayToIso, parseDay } from "../../../core/planner/dates.ts";
import { plain, type FindBadge } from "../../../core/find/query.ts";
import { Avatar } from "../Avatar/Avatar.tsx";
import { PickerRow, PickerSeparator } from "../PickerPopover/PickerParts.tsx";
import { SearchField } from "../SearchField/SearchField.tsx";
import { TextField } from "../TextField/TextField.tsx";
import { BADGE_WORDS, BadgeMark } from "./BadgeMark.tsx";
import type { FilterProperty } from "./BoardFilter.tsx";
import s from "./BoardFilter.module.css";

export interface FilterValueListProps {
  property: FilterProperty;
  filter: Filter;
  values: PropertyValues;
  onChange: (change: (old: Filter) => Filter) => void;
  lead?: ((property: PropertyId, key: string) => ReactNode) | undefined;
}

const parse = (text: string): number | undefined => {
  const value = Number(text.trim().replace(",", "."));
  return text.trim() && Number.isFinite(value) ? value : undefined;
};

/** One end of a number range. */
function RangeEnd({
  label,
  value,
  invalid,
  onValue,
}: {
  label: string;
  value: number | undefined;
  invalid: boolean;
  onValue: (value: number | undefined) => void;
}) {
  const [text, setText] = useState(String(value ?? ""));
  return (
    <TextField
      compact
      hideLabel
      label={label}
      placeholder="Any"
      inputMode="decimal"
      // What is typed, while it says the value ("1." is 1); else the value (cleared from outside).
      value={parse(text) === value ? text : String(value ?? "")}
      aria-invalid={invalid || undefined}
      onChange={(event) => {
        setText(event.target.value);
        onValue(parse(event.target.value));
      }}
    />
  );
}

/** One end of a date range. */
function DateEnd({
  label,
  value,
  invalid,
  onValue,
}: {
  label: string;
  value: number | undefined;
  invalid: boolean;
  onValue: (value: number | undefined) => void;
}) {
  const iso = value === undefined ? "" : dayToIso(value);
  const [text, setText] = useState(iso);
  return (
    <TextField
      type="date"
      compact
      hideLabel
      label={label}
      // What is typed, while it says the value; else the value (cleared from outside).
      value={parseDay(text) === value ? text : iso}
      aria-invalid={invalid || undefined}
      onChange={(event) => {
        setText(event.target.value);
        onValue(parseDay(event.target.value));
      }}
    />
  );
}

function setEnd(old: Filter, end: "from" | "to", value: number | undefined): Filter {
  const { [end]: _, ...rest } = old;
  return value === undefined ? rest : { ...rest, [end]: value };
}

const toggleNone = ({ none, ...rest }: Filter): Filter => (none ? rest : { ...rest, none: true });

/**
 * The values of one property: the search box of a long list, the range of a number, the values with their
 * counts and "None". Mount it again for each property: what was ticked then is what comes first.
 */
export function FilterValueList({
  property: { id, name, kind },
  filter,
  values: { rows: found, none },
  onChange,
  lead,
}: FilterValueListProps) {
  const [query, setQuery] = useState("");
  const [tickedAtOpen] = useState(filter.values);
  // A date has only its range and "None" (FR-008).
  const dated = kind === "date";
  const rows = dated ? [] : found;
  const long = rows.length > LONG_LIST;
  const ordered = long ? tickedFirst(rows, tickedAtOpen) : rows;
  const shown = long ? searchValues(ordered, query) : ordered;
  const first = long ? shown.filter((row) => tickedAtOpen.includes(row.key)) : [];
  const rest = shown.slice(first.length);
  const showNone = none !== undefined && (!long || plain("None").includes(plain(query.trim())));
  const ranged = kind !== "values";
  const End = dated ? DateEnd : RangeEnd;
  const reversed = rangeReversed(filter);

  const leading = (key: string): ReactNode => {
    if (id !== "badges") return lead?.(id, key);
    return (
      <span className={s.mark}>
        <BadgeMark badge={key as FindBadge} />
      </span>
    );
  };
  const row = ({ key, label, count, detail }: ValueRow) => (
    <PickerRow
      key={key}
      checked={filter.values.includes(key)}
      onCheckedChange={() => onChange((old) => toggleValue(old, key))}
      leading={leading(key)}
      name={
        id === "badges" ? (
          BADGE_WORDS[key as FindBadge]
        ) : detail ? (
          <>
            {label} <span className={s.detail}>{detail}</span>
          </>
        ) : (
          label
        )
      }
      trailing={String(count)}
    />
  );

  return (
    <>
      {long && (
        <div className={s.search}>
          <SearchField
            label={`Search ${name.toLowerCase()}`}
            placeholder={`Search ${name.toLowerCase()}`}
            compact
            value={query}
            onValueChange={setQuery}
          />
        </div>
      )}
      {ranged && (
        <div className={dated ? `${s.range} ${s.dates}` : s.range}>
          <span>From</span>
          <End
            label="From"
            value={filter.from}
            invalid={reversed}
            onValue={(value) => onChange((old) => setEnd(old, "from", value))}
          />
          <span>{dated ? "To" : "to"}</span>
          <End
            label="To"
            value={filter.to}
            invalid={reversed}
            onValue={(value) => onChange((old) => setEnd(old, "to", value))}
          />
        </div>
      )}
      {reversed && (
        <p className={s.error} role="alert">
          From is after To, so the range is not applied.
        </p>
      )}
      {long && shown.length === 0 && !showNone ? (
        <p className={s.message} role="status">
          No {id === "tags" ? "tag" : "value"} matches “{query.trim()}”.
        </p>
      ) : rows.length === 0 && none === undefined ? (
        <p className={s.message}>
          {id === "badges" ? "No badges on this board" : "No value on this board"}
        </p>
      ) : (
        <div className={s.list}>
          {ranged && <PickerSeparator />}
          {first.map(row)}
          {first.length > 0 && rest.length > 0 && <PickerSeparator />}
          {rest.map(row)}
          {showNone && (
            <>
              {shown.length > 0 && <PickerSeparator />}
              <PickerRow
                checked={filter.none === true}
                onCheckedChange={() => onChange(toggleNone)}
                leading={id === "assignee" ? <Avatar size="sm" card={false} /> : undefined}
                name="None"
                trailing={String(none)}
              />
            </>
          )}
        </div>
      )}
    </>
  );
}
