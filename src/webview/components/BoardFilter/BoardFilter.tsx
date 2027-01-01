import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { FilterFieldsMessage } from "../../../core/find/filterFields.ts";
import {
  fieldProperty,
  isFiltering,
  type Filter,
  type FilterField,
  type PropertyId,
  type PropertyKind,
} from "../../../core/find/filters.ts";
import type { PropertyValues } from "../../../core/find/filterValues.ts";
import { Badge } from "../Badge/Badge.tsx";
import { Button } from "../Button/Button.tsx";
import { Hint } from "../Hint/Hint.tsx";
import { Glyph } from "../icons.tsx";
import { PopoverPanel } from "../PopoverPanel/PopoverPanel.tsx";
import { FilterNote } from "./FilterNote.tsx";
import { FilterRow } from "./FilterRow.tsx";
import { FilterTip } from "./FilterTip.tsx";
import { FilterValueList } from "./FilterValueList.tsx";
import { MoreFilters } from "./MoreFilters.tsx";
import s from "./BoardFilter.module.css";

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

export interface BoardFilterProps {
  /** What the board offers, in the order of the list. */
  properties: readonly FilterProperty[];
  filters: readonly Filter[];
  /** The values of one property; asked for only while a list or the tooltip shows them. */
  values: (property: PropertyId) => PropertyValues;
  /** `Find.setFilter`. */
  onChange: (property: PropertyId, change: (old: Filter) => Filter) => void;
  /** `Find.clearFilter`. */
  onClear: (property: PropertyId) => void;
  /** `Find.clearFilters`. */
  onClearAll: () => void;
  more: FilterMore;
  /** Before a value's name: the type's tile, the state's ring, the person. Badges draw their own. */
  lead?: (property: PropertyId, key: string) => ReactNode;
  /** What is open, when the page holds it; null is closed. */
  view?: FilterView | null;
  onViewChange?: (view: FilterView | null) => void;
  defaultView?: FilterView;
  /** Draws the button's tooltip open (stories). */
  tipOpen?: boolean;
  /** While no work item is on the board. */
  disabled?: boolean;
}

const FIRST = '[data-property], input[type="search"], input, [role="checkbox"]';

/** The Filter button of a board's header and its panel (062/FR-001 to FR-008, FR-016 to FR-024), on PopoverPanel. */
export function BoardFilter({
  properties,
  filters,
  values,
  onChange,
  onClear,
  onClearAll,
  more,
  lead,
  view,
  onViewChange,
  defaultView,
  tipOpen,
  disabled,
}: BoardFilterProps) {
  const [own, setOwn] = useState<FilterView | null>(defaultView ?? null);
  const current = view === undefined ? own : view;
  const show = useCallback(
    (next: FilterView | null): void => {
      setOwn(next);
      onViewChange?.(next);
    },
    [onViewChange],
  );
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  const open = current !== null && !disabled;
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
  const used = properties.flatMap((p) => {
    const filter = filters.find((f) => f.property === p.id);
    return filter ? [{ property: p, filter }] : [];
  });
  const applied = used.filter(
    ({ property: p, filter }) => (p.state ?? "ready") === "ready" && isFiltering(filter),
  );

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
      onClick={() => show("list")}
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
  ) : (
    <div ref={head} className={`${s.head} ${s.listHead}`}>
      <b className={s.title}>Filter</b>
      <Button
        variant="link"
        compact
        disabled={used.length === 0}
        onClick={() => {
          body.current?.querySelector<HTMLElement>("[data-property]")?.focus();
          onClearAll();
        }}
      >
        Clear all
      </Button>
    </div>
  );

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
            show("list");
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
        <Button variant="raw" onClick={() => show("more")}>
          <Glyph name="plus" size={12} className={s.chevron} />
          <span className={s.name}>More filters…</span>
          <Glyph name="chevron-right" size={14} className={s.chevron} />
        </Button>
      </span>
    </div>
  );

  return (
    <span className={s.root}>
      <Hint
        disabled={open || applied.length === 0}
        text={<FilterTip lines={applied} values={values} />}
        {...(tipOpen ? { open: true } : {})}
      >
        <Button
          ref={button}
          variant="secondary"
          compact
          // On while the panel is open or something is filtered; `aria-expanded` says the panel alone.
          expanded={open || applied.length > 0}
          aria-expanded={open}
          haspopup="dialog"
          {...(open ? { controls: id } : {})}
          {...(disabled ? { disabled } : {})}
          ariaLabel={applied.length ? `Filter: ${String(applied.length)} in use` : "Filter"}
          onClick={() => show(open ? null : "list")}
        >
          <Glyph name="filter" size={12} />
          Filter
          {applied.length > 0 && (
            <Badge tone="count" size="sm" solid>
              {applied.length}
            </Badge>
          )}
          <Glyph name="chevron-down" size={12} className={s.caret} />
        </Button>
      </Hint>
      <PopoverPanel
        id={id}
        open={open}
        onOpenChange={(next) => {
          if (!next) show(null);
        }}
        anchor={button}
        label={inMore ? "More filters" : property ? `Filter by ${property.name}` : "Filter"}
        initialFocus={(panel) => panel?.querySelector<HTMLElement>(FIRST)}
        className={s.panel}
        header={header}
        footer={footer}
      >
        <div ref={body} className={inMore || property ? `${s.body} ${s.values}` : s.body}>
          {inMore ? (
            <MoreFilters
              fields={more.fields}
              onRetry={more.onRetry}
              onPick={(field) => {
                setPicked(field);
                more.onAdd(field.ref);
                show(fieldProperty(field.ref));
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
                  onOpen={() => show(p.id)}
                  onRemove={() => onClear(p.id)}
                />
              ))}
            </div>
          )}
        </div>
      </PopoverPanel>
    </span>
  );
}
