import type { ReactNode } from "react";
import { rangeReversed, type Filter, type PropertyId } from "../../../core/find/filters.ts";
import { filterText, type PropertyValues } from "../../../core/find/filterValues.ts";
import type { FindBadge } from "../../../core/find/query.ts";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import { BadgeMark } from "./BadgeMark.tsx";
import type { FilterProperty } from "./BoardFilter.tsx";
import { labelled } from "./FilterTip.tsx";
import s from "./BoardFilter.module.css";

interface Summary {
  tone?: string | undefined;
  title?: string;
  shown?: ReactNode;
}

/** What the row of a property in use says: its values or range, or why nothing is filtered by it. */
function summaryOf(
  { id, name, kind, state }: FilterProperty,
  filter: Filter,
  values: (property: PropertyId) => PropertyValues,
): Summary {
  if (state === "reading") return { tone: s.reading, shown: <i>Reading…</i> };
  if (state === "failed")
    return { tone: s.danger, title: `Open ${name} to retry`, shown: <i>Values not read</i> };
  if (rangeReversed(filter))
    return {
      tone: s.danger,
      title: "From is after To, so the range is not applied",
      shown: <i>Range not valid</i>,
    };
  const text = filterText(kind, filter, labelled(id, values(id)));
  if (!text) return {};
  return {
    title: `${name}: ${text.full}`,
    shown: (
      <>
        {id === "badges" ? (
          values(id)
            .rows.filter((row) => filter.values.includes(row.key))
            .slice(0, 2)
            .map(({ key }) => <BadgeMark key={key} badge={key as FindBadge} />)
        ) : (
          <i>{text.text}</i>
        )}
        {text.more > 0 && <u>+{text.more}</u>}
      </>
    ),
  };
}

/** One row of the list (062/FR-016, FR-017): a property in use shows its values and × in place of the arrow. */
export function FilterRow({
  property,
  filter,
  values,
  onOpen,
  onRemove,
}: {
  property: FilterProperty;
  filter: Filter | undefined;
  values: (property: PropertyId) => PropertyValues;
  onOpen: () => void;
  onRemove: () => void;
}) {
  const { tone = "", title, shown } = filter ? summaryOf(property, filter, values) : {};
  return (
    <div className={filter ? `${s.row} ${s.used}` : s.row}>
      <Button variant="raw" data-property={property.id} title={title} onClick={onOpen}>
        <span className={s.name}>{property.name}</span>
        {filter ? (
          <span className={`${s.summary} ${tone}`}>{shown}</span>
        ) : (
          <Glyph name="chevron-right" size={14} className={s.chevron} />
        )}
      </Button>
      {filter && (
        <span className={s.remove}>
          <Button
            variant="icon"
            compact
            icon="x"
            label={`Stop filtering by ${property.name}`}
            onClick={(event) => {
              // The row stays and this button goes: the focus stays on the row.
              event.currentTarget
                .closest(`.${s.row!}`)
                ?.querySelector<HTMLElement>("[data-property]")
                ?.focus();
              onRemove();
            }}
          />
        </span>
      )}
    </div>
  );
}
