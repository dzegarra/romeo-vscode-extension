import {
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { isFiltering, type Filter, type PropertyId } from "../../../core/find/filters.ts";
import { filterText, type PropertyValues } from "../../../core/find/filterValues.ts";
import type { FindBadge, FindState } from "../../../core/find/query.ts";
import { cn } from "../../lib/cn.ts";
import { BadgeMark } from "./BadgeMark.tsx";
import {
  FilterList,
  type FilterMore,
  type FilterProperty,
  type FilterView,
} from "./FilterList.tsx";
import { FilterTip, labelled } from "./FilterTip.tsx";
import { Button } from "../Button/Button.tsx";
import { Hint } from "../Hint/Hint.tsx";
import { Glyph } from "../icons.tsx";
import { RotatingPlaceholder } from "../SearchField/RotatingPlaceholder.tsx";
import {
  SearchMatches,
  type SearchMatchesProps,
  type SearchResult,
} from "../SearchField/SearchMatches.tsx";
import { InputGroup, InputGroupAddon, InputGroupInput } from "../ui/input-group/input-group.tsx";
import s from "./FilterBar.module.css";

export interface FilterBarProps {
  /** The text typed (`Find.typed`). */
  value: string;
  onChange: (text: string) => void;
  /** The ×: text, filters and chain (`Find.clear`). */
  onClear: () => void;
  /** Esc with the list closed: the text, then the chain (`Find.escape`). */
  onEscape: () => void;
  onNext: () => void;
  onPrevious: () => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  /** What matched. Left out while nothing is searched or filtered: no count and no arrows. */
  result?: SearchResult | undefined;
  /** The chain shown, or (`chain: false`) the one item asked for: the chip. */
  focus?: FindState["focus"] | undefined;
  /** Examples of what to type, from the board's own work items: shown in turn after the bar's own text, while it is empty. */
  examples?: readonly string[];
  /** While no work item is on the board. */
  disabled?: boolean;
  /** What the board offers, in the order of the list. */
  properties: readonly FilterProperty[];
  filters: readonly Filter[];
  /** The values of one property; asked for only while shown. */
  values: (property: PropertyId) => PropertyValues;
  /** `Find.setFilter`. */
  onFilterChange: (property: PropertyId, change: (old: Filter) => Filter) => void;
  /** `Find.clearFilter`. */
  onFilterClear: (property: PropertyId) => void;
  more: FilterMore;
  /** Before a value's name: the type's tile, the state's ring, the person. */
  lead?: (property: PropertyId, key: string) => ReactNode;
  /** What is open, when the page holds it; null is closed. */
  view?: FilterView | null;
  onViewChange?: (view: FilterView | null) => void;
  /** Draws the tooltip open (stories): of what is filtered or, with no filter, of similar matches. */
  tipOpen?: boolean;
}

/** What the empty bar reads; the short one with a chain or a filter. */
const OWN_TEXT = "Filter by id, title, person…";
const SHORT_TEXT = ["Id, title…"];

/** What is left for the text before what is filtered becomes a number (px). */
const TEXT_ROOM = 80;

type Used = { property: FilterProperty; filter: Filter };

/** One property: its name and values. Two: their names. */
function Words({ used, values }: { used: readonly Used[]; values: FilterBarProps["values"] }) {
  const [first, second] = used;
  if (second) return <i>{`${first!.property.name}, ${second.property.name}`}</i>;
  const {
    property: { id, name, kind },
    filter,
  } = first!;
  const text = filterText(kind, filter, labelled(id, values(id)))!;
  return (
    <>
      <i>{name}:</i>
      {id === "badges" ? (
        values(id)
          .rows.filter((row) => filter.values.includes(row.key))
          .slice(0, 2)
          .map(({ key }) => <BadgeMark key={key} badge={key as FindBadge} />)
      ) : (
        <i className={s.values}>{text.text}</i>
      )}
      {text.more > 0 && <u>+{text.more}</u>}
    </>
  );
}

/** The count and the arrows, in a width that walking does not change. */
function Matches(props: SearchMatchesProps) {
  const { result } = props;
  const similar = result !== undefined && result.count > 0 && result.similarTo !== undefined;
  return (
    <span
      className={cn(
        s.matches,
        result && s.shown,
        result?.count === 0 && s.none,
        similar && s.similar,
      )}
    >
      <SearchMatches {...props} />
    </span>
  );
}

/**
 * The one field of a board's header that filters it (062/FR-001, FR-016 to FR-018, FR-024): the funnel, the chain,
 * what is filtered, the text, the matches with their arrows and ×; `FilterList` under it.
 */
export function FilterBar({
  value,
  onChange,
  onClear,
  onEscape,
  onNext,
  onPrevious,
  inputRef: inputRefProp,
  result,
  focus,
  examples = [],
  disabled,
  properties,
  filters,
  values,
  onFilterChange,
  onFilterClear,
  more,
  lead,
  view,
  onViewChange,
  tipOpen,
}: FilterBarProps) {
  const [own, setOwn] = useState<FilterView | null>(null);
  const current = disabled ? null : view === undefined ? own : view;
  const open = current !== null;
  const show = useCallback(
    (next: FilterView | null): void => {
      setOwn(next);
      onViewChange?.(next);
    },
    [onViewChange],
  );
  const id = useId();
  const bar = useRef<HTMLDivElement>(null);
  const ownInput = useRef<HTMLInputElement>(null);
  const inputRef = inputRefProp ?? ownInput;
  // What the list was opened from: Esc gives it the focus back.
  const opener = useRef<HTMLElement>(null);
  const openFrom = (element: HTMLElement, next: FilterView | null): void => {
    opener.current = element;
    show(next);
  };

  const applied = properties.flatMap((property): Used[] => {
    const filter = filters.find((f) => f.property === property.id);
    return filter && (property.state ?? "ready") === "ready" && isFiltering(filter)
      ? [{ property, filter }]
      : [];
  });
  const active = value !== "" || focus !== undefined || filters.length > 0;

  // One or two properties are named, unless that leaves the text too little room.
  const text = useRef<HTMLSpanElement>(null);
  const token = useRef<HTMLSpanElement>(null);
  const measure = useRef<HTMLSpanElement>(null);
  const [tight, setTight] = useState(false);
  const named = applied.length > 0 && applied.length < 3;
  useLayoutEffect(() => {
    if (!named) return undefined;
    // The text and the token share the same room, whichever form the token has.
    const fit = (): void =>
      setTight(
        text.current!.offsetWidth + token.current!.offsetWidth - measure.current!.offsetWidth <
          TEXT_ROOM,
      );
    fit();
    const observer = new ResizeObserver(fit);
    for (const ref of [bar, text, token, measure]) observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [named]);
  const short = !named || tight;

  const onInputKey = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing) return;
    const { key, shiftKey, altKey, ctrlKey, metaKey } = event;
    const plain = !shiftKey && !altKey && !ctrlKey && !metaKey;
    const vertical = key === "ArrowDown" || key === "ArrowUp";
    let act: (() => void) | undefined;
    if (key === "Enter")
      act = () => {
        if (open) show(null);
        (shiftKey ? onPrevious : onNext)();
      };
    else if (key === "ArrowDown" && altKey && !shiftKey && !ctrlKey && !metaKey)
      act = () => openFrom(event.currentTarget, "list");
    else if (vertical && plain && open)
      act = () => {
        const rows = document.getElementById(id)?.querySelectorAll<HTMLElement>("[data-property]");
        rows?.[key === "ArrowDown" ? 0 : rows.length - 1]?.focus();
      };
    else if (vertical && plain) act = key === "ArrowDown" ? onNext : onPrevious;
    if (!act) return;
    event.preventDefault();
    act();
  };

  // One step at a time, from anywhere in the bar: the list, the text, the chain (FR-018).
  const onBarKey = (event: KeyboardEvent): void => {
    if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    if (open) show(null);
    else onEscape();
  };

  const full = named && <Words used={applied} values={values} />;

  return (
    <>
      {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- Esc from any control of the bar */}
      <div className={s.slot} role="search" onKeyDown={onBarKey}>
        <div ref={bar} className={s.anchor}>
          <InputGroup
            size="sm"
            className={cn(s.bar, active && s.on, open && s.open, disabled && s.disabled)}
          >
            <InputGroupAddon className={s.start}>
              <span className={s.funnel}>
                <Button
                  variant="icon"
                  compact
                  label="Choose filters"
                  expanded={open}
                  haspopup="dialog"
                  {...(open ? { controls: id } : {})}
                  {...(disabled ? { disabled } : {})}
                  onClick={(event) => openFrom(event.currentTarget, open ? null : "list")}
                >
                  <Glyph name="filter" size={12} />
                  <Glyph name="chevron-down" size={10} />
                </Button>
              </span>
              {focus && (
                <span
                  className={s.chip}
                  title={`${focus.chain ? "Chain of " : ""}#${String(focus.id)}`}
                >
                  {focus.chain && <Glyph name="link" size={12} />}#{focus.id}
                </span>
              )}
              {applied.length > 0 && (
                <span ref={token} className={s.token}>
                  <Hint
                    disabled={open}
                    text={<FilterTip lines={applied} values={values} />}
                    {...(tipOpen ? { open: true } : {})}
                  >
                    <Button
                      variant="raw"
                      ariaLabel={
                        !named
                          ? `Filtered by ${String(applied.length)} properties`
                          : `Filtered by ${applied.map((u) => u.property.name).join(", ")}`
                      }
                      haspopup="dialog"
                      aria-expanded={open}
                      {...(disabled ? { disabled } : {})}
                      onClick={(event) => openFrom(event.currentTarget, "list")}
                    >
                      <span className={cn(s.chip, s.filtered)}>
                        {short ? (
                          <>
                            <Glyph name="filter" size={10} />
                            {applied.length}
                          </>
                        ) : (
                          full
                        )}
                      </span>
                    </Button>
                  </Hint>
                </span>
              )}
            </InputGroupAddon>
            <span ref={text} className={s.field}>
              <InputGroupInput
                ref={inputRef}
                className={s.input}
                type="search"
                autoComplete="off"
                spellCheck={false}
                aria-label="Find a work item by id, title or person"
                aria-keyshortcuts="Alt+ArrowDown"
                disabled={disabled}
                value={value}
                onChange={(event) => {
                  // Never over the matches while typing (FR-001).
                  if (open) openFrom(event.target, null);
                  onChange(event.target.value);
                }}
                onKeyDown={onInputKey}
              />
              {value === "" && (
                <RotatingPlaceholder
                  texts={focus || applied.length ? SHORT_TEXT : [OWN_TEXT, ...examples]}
                />
              )}
            </span>
            <InputGroupAddon align="inline-end" className={s.end}>
              <Matches
                result={result}
                onNext={onNext}
                onPrevious={onPrevious}
                {...(tipOpen && !applied.length ? { tipOpen } : {})}
              />
              {active && !disabled && (
                <Button
                  variant="icon"
                  compact
                  icon="x"
                  label="Clear the text, the filters and the chain"
                  onClick={() => {
                    show(null);
                    onClear();
                    inputRef.current?.focus();
                  }}
                />
              )}
            </InputGroupAddon>
          </InputGroup>
          {named && (
            <span ref={measure} className={cn(s.chip, s.filtered, s.measure)} aria-hidden="true">
              {full}
            </span>
          )}
        </div>
      </div>
      {/* Beside the bar, not in it: its keys must not reach the bar's. */}
      <FilterList
        id={id}
        view={current}
        onViewChange={show}
        anchor={bar}
        returnFocus={opener}
        sideOffset={6}
        properties={properties}
        filters={filters}
        values={values}
        onChange={onFilterChange}
        onClear={onFilterClear}
        more={more}
        lead={lead}
      />
    </>
  );
}
