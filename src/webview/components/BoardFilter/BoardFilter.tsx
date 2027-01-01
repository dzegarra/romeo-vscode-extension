import {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import {
  isFiltering,
  type Filter,
  type PropertyId,
  type PropertyKind,
} from "../../../core/find/filters.ts";
import type { PropertyValues } from "../../../core/find/filterValues.ts";
import { Badge } from "../Badge/Badge.tsx";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import { PopoverPanel } from "../PopoverPanel/PopoverPanel.tsx";
import { FilterValueList } from "./FilterValueList.tsx";
import { rangeText } from "./rangeText.ts";
import s from "./BoardFilter.module.css";

export interface FilterProperty {
  id: PropertyId;
  name: string;
  kind: PropertyKind;
}

/** What the open panel shows: the list of properties, or the values of one. */
export type FilterView = "list" | PropertyId;

export interface BoardFilterProps {
  /** The button: where the focus goes when the last chip is removed (`FilterChips`). */
  ref?: Ref<HTMLButtonElement>;
  /** What the board offers, in the order of the list. */
  properties: readonly FilterProperty[];
  filters: readonly Filter[];
  /** The values of one property; asked for only while its list is open. */
  values: (property: PropertyId) => PropertyValues;
  /** `Find.setFilter`. */
  onChange: (property: PropertyId, change: (old: Filter) => Filter) => void;
  /** `Find.clearFilter`. */
  onClear: (property: PropertyId) => void;
  /** Before a value's name: the type's tile, the state's ring, the person. Badges draw their own. */
  lead?: (property: PropertyId, key: string) => ReactNode;
  /** What is open, when the page holds it (a chip opens a property); null is closed. */
  view?: FilterView | null;
  onViewChange?: (view: FilterView | null) => void;
  defaultView?: FilterView;
  /** While no work item is on the board. */
  disabled?: boolean;
}

/** The Filter button of a board's header and its panel (062/FR-001 to FR-008), on PopoverPanel. */
export function BoardFilter({
  ref,
  properties,
  filters,
  values,
  onChange,
  onClear,
  lead,
  view,
  onViewChange,
  defaultView,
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
  useImperativeHandle(ref, () => button.current!, []);
  const id = useId();

  const open = current !== null && !disabled;
  const property = properties.find((p) => p.id === current);
  const filterOf = (p: PropertyId): Filter =>
    filters.find((f) => f.property === p) ?? { property: p, values: [] };
  const inUse = properties.filter((p) => isFiltering(filterOf(p.id))).length;

  // Going to a property or back swaps what is in the panel: the focus follows.
  const body = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const last = useRef<FilterView | null>(current);
  useEffect(() => {
    const from = last.current;
    last.current = current;
    if (from === null || current === null || from === current) return;
    // Two frames later: when the pressed element goes, the popover takes the focus itself, a frame later.
    const move = (): void => {
      const target =
        current === "list"
          ? body.current?.querySelector<HTMLElement>(`[data-property="${CSS.escape(from)}"]`)
          : body.current?.querySelector<HTMLElement>(
              'input[type="search"], input, [role="checkbox"]',
            );
      target?.focus();
    };
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(move);
    });
    return () => cancelAnimationFrame(frame);
  }, [current]);

  const set = property ? filterOf(property.id) : undefined;
  const nothingSet =
    !!set && !set.values.length && !set.none && set.from === undefined && set.to === undefined;

  return (
    <span className={s.root}>
      <Button
        ref={button}
        variant="secondary"
        compact
        // On while the panel is open or something is filtered; `aria-expanded` says the panel alone.
        expanded={open || inUse > 0}
        aria-expanded={open}
        haspopup="dialog"
        {...(open ? { controls: id } : {})}
        {...(disabled ? { disabled } : {})}
        ariaLabel={inUse ? `Filter: ${String(inUse)} in use` : "Filter"}
        onClick={() => show(open ? null : "list")}
      >
        <Glyph name="filter" size={12} />
        Filter
        {inUse > 0 && (
          <Badge tone="count" size="sm">
            {inUse}
          </Badge>
        )}
        <Glyph name="chevron-down" size={12} className={s.caret} />
      </Button>
      <PopoverPanel
        id={id}
        open={open}
        onOpenChange={(next) => {
          if (!next) show(null);
        }}
        anchor={button}
        label={property ? `Filter by ${property.name}` : "Filter"}
        initialFocus={(panel) =>
          panel?.querySelector<HTMLElement>(
            '[data-property], input[type="search"], input, [role="checkbox"]',
          )
        }
        className={s.panel}
        header={
          property &&
          set && (
            <div ref={head} className={s.head}>
              <Button
                variant="icon"
                compact
                icon="chevron-left"
                label="All properties"
                onClick={() => show("list")}
              />
              <b className={s.title}>{property.name}</b>
              <Button
                variant="link"
                compact
                disabled={nothingSet}
                onClick={() => {
                  onClear(property.id);
                  // Clear is about to be disabled: the focus would be lost with it.
                  head.current?.querySelector("button")?.focus();
                }}
              >
                Clear
              </Button>
            </div>
          )
        }
      >
        <div ref={body} className={property ? `${s.body} ${s.values}` : s.body}>
          {property && set ? (
            <FilterValueList
              key={property.id}
              property={property}
              filter={set}
              values={values(property.id)}
              onChange={(change) => onChange(property.id, change)}
              lead={lead}
            />
          ) : (
            <div className={s.properties}>
              {properties.map((p) => {
                const filter = filterOf(p.id);
                const ticked = filter.values.length + (filter.none ? 1 : 0);
                const range = rangeText(p.kind, filter);
                return (
                  <Button key={p.id} variant="raw" data-property={p.id} onClick={() => show(p.id)}>
                    <span className={s.name}>{p.name}</span>
                    {range && <span className={s.rangeText}>{range}</span>}
                    {ticked > 0 && (
                      <Badge tone="count" size="sm">
                        {ticked}
                      </Badge>
                    )}
                    <Glyph name="chevron-right" size={14} className={s.chevron} />
                  </Button>
                );
              })}
            </div>
          )}
        </div>
      </PopoverPanel>
    </span>
  );
}
