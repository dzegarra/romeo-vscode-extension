import { useEffect, useRef, type ReactNode } from "react";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import {
  Combobox,
  ComboboxInput,
  ComboboxList,
  ComboboxTrigger,
} from "../ui/combobox/combobox.tsx";
import { Command } from "../ui/command/command.tsx";
import { PopoverContent } from "../ui/popover/popover.tsx";
import s from "./ReleaseCombobox.module.css";

export interface ReleaseComboboxProps {
  /** The ids of the elements that name the trigger. */
  labelledBy: string;
  /** The accessible name of the list. */
  listLabel: string;
  /** What the trigger shows before its chevron. */
  value: ReactNode;
  /** An amber edge: the lead has to choose. */
  ask?: boolean;
  disabled?: boolean;
  /** Off: nothing to open (loading, or no rows). */
  chevron?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The search field's placeholder and name; none: no search. */
  search?: string;
  query?: string;
  onQueryChange?: (query: string) => void;
  /** Beside the search field: "3 of 14". */
  count?: string;
  /** The marked row's value. */
  active: string;
  onActiveChange: (value: string) => void;
  /** `ComboboxItem`s. */
  children: ReactNode;
}

/**
 * The picker of a move (041), on baby-ui's `combobox`: a field-sized trigger and a popup as wide as it. The rows are
 * filtered by the caller (matches stay under their parents), so the popup holds its own `Command`, which the kit's
 * `ComboboxContent` does not let us configure.
 */
export function ReleaseCombobox({
  labelledBy,
  listLabel,
  value,
  ask,
  disabled,
  chevron = true,
  open,
  onOpenChange,
  search,
  query = "",
  onQueryChange,
  count,
  active,
  onActiveChange,
  children,
}: ReleaseComboboxProps) {
  const command = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  // The marked row is shown on open, with up to two rows above it.
  useEffect(() => {
    if (!open) return undefined;
    const frame = requestAnimationFrame(() => {
      const box = list.current;
      const row = box?.querySelector<HTMLElement>('[cmdk-item][data-selected="true"]');
      if (!box || !row) return;
      const above = row.getBoundingClientRect().top - box.getBoundingClientRect().top;
      box.scrollTop += above - 2 * row.offsetHeight;
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  return (
    <Combobox open={open} onOpenChange={(next) => onOpenChange(next)}>
      <ComboboxTrigger
        size="sm"
        disabled={disabled}
        aria-labelledby={labelledBy}
        aria-expanded={open}
        className={cx(s.trigger, ask && s.ask)}
      >
        {value}
        {chevron && (
          <span className={s.glyph}>
            <Glyph name="chevron-down" size={14} />
          </span>
        )}
      </ComboboxTrigger>
      <PopoverContent
        size="sm"
        align="start"
        className={s.popup}
        aria-label={listLabel}
        {...(search === undefined ? { initialFocus: command } : {})}
      >
        <Command
          ref={command}
          shouldFilter={false}
          value={active}
          onValueChange={onActiveChange}
          label={listLabel}
          tabIndex={-1}
          className={s.command}
        >
          {search !== undefined && (
            <div className={s.q}>
              <div className={s.search}>
                <ComboboxInput
                  placeholder={search}
                  aria-label={search}
                  value={query}
                  onValueChange={onQueryChange}
                />
              </div>
              {count !== undefined && <span className={s.count}>{count}</span>}
            </div>
          )}
          <ComboboxList ref={list} aria-label={listLabel} className={s.list}>
            {children}
          </ComboboxList>
        </Command>
      </PopoverContent>
    </Combobox>
  );
}
