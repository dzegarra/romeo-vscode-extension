import { useEffect, useRef, type RefObject } from "react";
import type { Filter, PropertyId } from "../../../core/find/filters.ts";
import { chipText, type PropertyValues } from "../../../core/find/filterValues.ts";
import type { FindBadge } from "../../../core/find/query.ts";
import { BadgeMark, badgeName } from "../BoardFilter/BadgeMark.tsx";
import type { FilterProperty } from "../BoardFilter/BoardFilter.tsx";
import { Button } from "../Button/Button.tsx";
import { Chip } from "../Chip/Chip.tsx";
import s from "./FilterChips.module.css";

export interface FilterChipsProps {
  /** As given to `BoardFilter`: the order of the chips. */
  properties: readonly FilterProperty[];
  filters: readonly Filter[];
  /** As given to `BoardFilter`: the labels and order of a chip's values. */
  values: (property: PropertyId) => PropertyValues;
  /** The chip's text was pressed: open the values of the property. */
  onOpen: (property: PropertyId) => void;
  /** `Find.clearFilter`. */
  onRemove: (property: PropertyId) => void;
  /** `Find.clearFilters`. */
  onClearAll: () => void;
  /** The Filter button: where the focus goes when no chip follows the removed one. */
  filterButton: RefObject<HTMLButtonElement | null>;
}

/** The chip row under a board's header (062/FR-016 to FR-018): nothing while nothing is filtered. */
export function FilterChips({
  properties,
  filters,
  values,
  onOpen,
  onRemove,
  onClearAll,
  filterButton,
}: FilterChipsProps) {
  const row = useRef<HTMLDivElement>(null);
  // The place of the chip just removed: the next one has it after the redraw.
  const removed = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (removed.current === undefined) return;
    const next = row.current?.children[removed.current]?.querySelector("button");
    removed.current = undefined;
    (next ?? filterButton.current)?.focus();
  });

  const chips = properties.flatMap((property) => {
    const filter = filters.find((f) => f.property === property.id);
    if (!filter) return [];
    const badges = property.id === "badges";
    const listed = values(property.id).rows;
    const rows = badges
      ? listed.map((r) => ({ ...r, label: badgeName(r.key as FindBadge) }))
      : listed;
    const text = chipText(property.name, property.kind, filter, rows);
    if (!text) return [];
    const marks = badges ? rows.filter((r) => filter.values.includes(r.key)) : [];
    return [{ property, ...text, marks }];
  });
  if (!chips.length) return null;

  return (
    <div ref={row} className={s.row} role="group" aria-label="Filters">
      {chips.map(({ property, text, full, marks }, i) => (
        <span key={property.id} className={s.chip}>
          <Chip
            label={marks.length ? `${property.name}:` : text}
            trail={
              marks.length ? (
                <>
                  {marks.slice(0, 2).map((r) => (
                    <BadgeMark key={r.key} badge={r.key as FindBadge} />
                  ))}
                  {marks.length > 2 && `+${String(marks.length - 2)}`}
                </>
              ) : undefined
            }
            color="var(--link)"
            title={full}
            aria-label={full}
            onClick={() => onOpen(property.id)}
            removeLabel={`Stop filtering by ${property.name}`}
            onRemove={() => {
              removed.current = i;
              onRemove(property.id);
            }}
          />
        </span>
      ))}
      <Button
        variant="link"
        compact
        onClick={() => {
          removed.current = chips.length;
          onClearAll();
        }}
      >
        Clear all
      </Button>
    </div>
  );
}
