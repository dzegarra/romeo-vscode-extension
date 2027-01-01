import { useState } from "react";
import type { FilterFieldsMessage } from "../../../core/find/filterFields.ts";
import type { FilterField } from "../../../core/find/filters.ts";
import { plain } from "../../../core/find/query.ts";
import { Button } from "../Button/Button.tsx";
import { SearchField } from "../SearchField/SearchField.tsx";
import { FilterNote } from "./FilterNote.tsx";
import s from "./BoardFilter.module.css";

export interface MoreFiltersProps {
  /** What the host offers; undefined until it answers. */
  fields: Pick<FilterFieldsMessage, "state" | "offered"> | undefined;
  onPick: (field: FilterField) => void;
  onRetry: () => void;
}

/** A name that carries its reference name (two of one name) shows it where the type's name goes. */
function split({ name, ref, typeName }: FilterField): [string, string | undefined] {
  const suffix = ` (${ref})`;
  return name.endsWith(suffix) ? [name.slice(0, -suffix.length), ref] : [name, typeName];
}

/** More filters… (062/FR-019, FR-022): the fields that can be added, with their search box. */
export function MoreFilters({ fields, onPick, onRetry }: MoreFiltersProps) {
  const [query, setQuery] = useState("");
  if (!fields || fields.state === "loading")
    return <FilterNote kind="reading">Reading the fields…</FilterNote>;
  if (fields.state === "failed")
    return (
      <FilterNote kind="failed" onRetry={onRetry}>
        The fields could not be read.
      </FilterNote>
    );
  if (!fields.offered.length)
    return <FilterNote>Every field of this board is already in the list.</FilterNote>;
  const wanted = plain(query.trim());
  const shown = fields.offered.filter((field) => plain(field.name).includes(wanted));
  return (
    <>
      <div className={s.search}>
        <SearchField
          label="Search fields"
          placeholder="Search fields"
          compact
          value={query}
          onValueChange={setQuery}
        />
      </div>
      {shown.length === 0 ? (
        <FilterNote>No field matches “{query.trim()}”.</FilterNote>
      ) : (
        <div className={s.properties}>
          {shown.map((field) => {
            const [name, type] = split(field);
            return (
              <Button key={field.ref} variant="raw" onClick={() => onPick(field)}>
                <span className={s.fieldName}>{name}</span>
                <span className={s.fieldType} title={type}>
                  {type}
                </span>
              </Button>
            );
          })}
        </div>
      )}
    </>
  );
}
