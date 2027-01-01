// The panel of the filters (062/FR-001 to FR-008, FR-016 to FR-024): the list of properties, the values of one and
// More filters…, on PopoverPanel. `FilterBar` opens it under the bar.
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import type { FilterFieldsMessage } from "../../../core/find/filterFields.ts";
import {
  fieldProperty,
  type Filter,
  type FilterField,
  type PropertyId,
  type PropertyKind,
} from "../../../core/find/filters.ts";
import type { PropertyValues } from "../../../core/find/filterValues.ts";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import { PopoverPanel } from "../PopoverPanel/PopoverPanel.tsx";
import { FilterNote } from "./FilterNote.tsx";
import { FilterRow } from "./FilterRow.tsx";
import { FilterValueList } from "./FilterValueList.tsx";
import { MoreFilters } from "./MoreFilters.tsx";
import s from "./FilterList.module.css";

export interface FilterProperty {
  id: PropertyId;
  name: string;
  kind: PropertyKind;
  /** An added field's: it can be removed, and nothing is filtered by it until "ready" (062/FR-022). */
  state?: "reading" | "ready" | "failed";
}

/** What the open panel shows: the list of properties, More filters…, or the values of one property. */
export type FilterView = "list" | "more" | PropertyId;

/** More filters… and the added fields (062/FR-019 to FR-022). */
export interface FilterMore {
  /** What the host offers; undefined until it answers. */
  fields: Pick<FilterFieldsMessage, "state" | "offered"> | undefined;
  onAdd: (ref: string) => void;
  onRemove: (ref: string) => void;
  onRetry: () => void;
}

export interface FilterListProps {
  /** The panel's id, for `aria-controls`. */
  id: string;
  /** What is open; null is closed. */
  view: FilterView | null;
  onViewChange: (view: FilterView | null) => void;
  /** What the panel hangs from. */
  anchor: RefObject<HTMLElement | null>;
  /** What gets the focus back on Esc (default: `anchor`). */
  returnFocus?: RefObject<HTMLElement | null>;
  sideOffset?: number;
  /** What the board offers, in the order of the list. */
  properties: readonly FilterProperty[];
  filters: readonly Filter[];
  /** The values of one property; asked for only while shown. */
  values: (property: PropertyId) => PropertyValues;
  /** `Find.setFilter`. */
  onChange: (property: PropertyId, change: (old: Filter) => Filter) => void;
  /** `Find.clearFilter`. */
  onClear: (property: PropertyId) => void;
  more: FilterMore;
  /** Before a value's name: the type's tile, the state's ring, the person. Badges draw their own. */
  lead?: ((property: PropertyId, key: string) => ReactNode) | undefined;
}

const FIRST = '[data-property], input[type="search"], input, [role="checkbox"]';

export function FilterList({
  id,
  view: current,
  onViewChange,
  anchor,
  returnFocus,
  sideOffset,
  properties,
  filters,
  values,
  onChange,
  onClear,
  more,
  lead,
}: FilterListProps) {
  const open = current !== null;
  // A field just picked has its values open before the board lists it.
  const [picked, setPicked] = useState<FilterField>();
  const property =
    properties.find((p) => p.id === current) ??
    (picked && current === fieldProperty(picked.ref)
      ? { id: current, name: picked.name, kind: picked.kind, state: "reading" as const }
      : undefined);
  const inMore = current === "more";
  const filterOf = (p: PropertyId): Filter =>
    filters.find((f) => f.property === p) ?? { property: p, values: [] };

  // Going to a view or back swaps what is in the panel: the focus follows.
  const body = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const moreRow = useRef<HTMLSpanElement>(null);
  const last = useRef<FilterView | null>(current);
  useEffect(() => {
    const from = last.current;
    last.current = current;
    if (from === null || current === null || from === current) return;
    // Two frames later: when the pressed element goes, the popover takes the focus itself, a frame later.
    const move = (): void => {
      const target =
        current !== "list"
          ? (body.current?.querySelector<HTMLElement>(
              'input[type="search"], input, [role="checkbox"]',
            ) ?? head.current?.querySelector<HTMLElement>("button"))
          : from === "more"
            ? moreRow.current?.querySelector<HTMLElement>("button")
            : body.current?.querySelector<HTMLElement>(`[data-property="${CSS.escape(from)}"]`);
      target?.focus();
    };
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(move);
    });
    return () => cancelAnimationFrame(frame);
  }, [current]);

  const set = !inMore && property ? filterOf(property.id) : undefined;
  const nothingSet =
    !!set && !set.values.length && !set.none && set.from === undefined && set.to === undefined;
  const added = property?.state !== undefined;

  const back = (
    <Button
      variant="icon"
      compact
      icon="chevron-left"
      label="All properties"
      onClick={() => onViewChange("list")}
    />
  );
  const header = inMore ? (
    <div ref={head} className={s.head}>
      {back}
      <b className={s.title}>More filters</b>
    </div>
  ) : property && set ? (
    <div ref={head} className={s.head}>
      {back}
      <b className={s.title}>{property.name}</b>
      <Button
        variant="link"
        compact
        disabled={nothingSet || (added && property.state !== "ready")}
        onClick={() => {
          onClear(property.id);
          // Clear is about to be disabled: the focus would be lost with it.
          head.current?.querySelector("button")?.focus();
        }}
      >
        Clear
      </Button>
    </div>
  ) : undefined;

  const ref = property?.id.startsWith("field:") ? property.id.slice("field:".length) : "";
  const footer = inMore ? undefined : property ? (
    added && (
      <div className={s.foot}>
        <Button
          variant="ghost"
          compact
          title={`Remove ${property.name} from the list and stop filtering by it`}
          onClick={() => {
            more.onRemove(ref);
            onClear(property.id);
            setPicked(undefined);
            // Back to More filters…: the field's row is about to go.
            last.current = "more";
            onViewChange("list");
          }}
        >
          <Glyph name="x" size={12} />
          Remove from the list
        </Button>
      </div>
    )
  ) : (
    <div className={`${s.foot} ${s.moreFoot}`}>
      <span ref={moreRow} className={s.properties}>
        <Button variant="raw" onClick={() => onViewChange("more")}>
          <Glyph name="plus" size={12} className={s.chevron} />
          <span className={s.name}>More filters…</span>
          <Glyph name="chevron-right" size={14} className={s.chevron} />
        </Button>
      </span>
    </div>
  );

  // In the list of properties, Up and Down move between its rows, "More filters…" included (FR-024).
  const onArrows = (event: KeyboardEvent): void => {
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!step || current !== "list" || event.altKey) return;
    const rows = [
      ...(body.current?.querySelectorAll<HTMLElement>("[data-property]") ?? []),
      ...(moreRow.current?.querySelectorAll<HTMLElement>("button") ?? []),
    ];
    // From a row's × too: it moves from its row.
    const at = rows.findIndex((row) => row.parentElement?.contains(event.target as Node));
    event.preventDefault();
    rows[Math.min(rows.length - 1, Math.max(0, at + step))]?.focus();
  };

  return (
    <PopoverPanel
      id={id}
      open={open}
      onOpenChange={(next) => {
        if (!next) onViewChange(null);
      }}
      anchor={anchor}
      {...(returnFocus ? { returnFocus } : {})}
      {...(sideOffset === undefined ? {} : { sideOffset })}
      label={inMore ? "More filters" : property ? `Filter by ${property.name}` : "Filter"}
      initialFocus={(panel) => panel?.querySelector<HTMLElement>(FIRST)}
      className={s.panel}
      header={header}
      footer={footer && <div onKeyDown={onArrows}>{footer}</div>}
    >
      <div
        ref={body}
        className={inMore || property ? `${s.body} ${s.values}` : s.body}
        onKeyDown={onArrows}
      >
        {inMore ? (
          <MoreFilters
            fields={more.fields}
            onRetry={more.onRetry}
            onPick={(field) => {
              setPicked(field);
              more.onAdd(field.ref);
              onViewChange(fieldProperty(field.ref));
            }}
          />
        ) : property && set ? (
          property.state === "reading" ? (
            <FilterNote kind="reading">Reading the values…</FilterNote>
          ) : property.state === "failed" ? (
            <FilterNote kind="failed" onRetry={more.onRetry}>
              The values could not be read.
            </FilterNote>
          ) : (
            <FilterValueList
              key={property.id}
              property={property}
              filter={set}
              values={values(property.id)}
              onChange={(change) => onChange(property.id, change)}
              lead={lead}
            />
          )
        ) : (
          <div className={s.properties}>
            {properties.map((p) => (
              <FilterRow
                key={p.id}
                property={p}
                filter={filters.find((f) => f.property === p.id)}
                values={values}
                onOpen={() => onViewChange(p.id)}
                onRemove={() => onClear(p.id)}
              />
            ))}
          </div>
        )}
      </div>
    </PopoverPanel>
  );
}
