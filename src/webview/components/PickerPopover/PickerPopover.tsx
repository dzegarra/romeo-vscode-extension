import { useId, useRef, type ReactNode } from "react";
import { Badge } from "../Badge/Badge.tsx";
import { Button, type ButtonProps } from "../Button/Button.tsx";
import { Glyph, type GlyphName } from "../icons.tsx";
import { SearchField } from "../TextField/TextField.tsx";
import { Popover, PopoverContent } from "../ui/popover/popover.tsx";
import s from "./PickerPopover.module.css";

export interface PickerPopoverProps {
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The text on the trigger. */
  text: string;
  /** A count pill after the text (0 too); leave it out to show the text alone. */
  count?: number;
  /** A glyph before the text. */
  glyph?: GlyphName;
  /** The accessible name of the trigger when it differs from its text. */
  ariaLabel?: string;
  /** The tooltip of the trigger. */
  title?: string;
  disabled?: boolean;
  /** The trigger's size, as in `Button`: 24 px when set, else 32 px. */
  compact?: ButtonProps["compact"];
  /** The accessible name of the popup (a dialog). */
  label: string;
  /** The accessible name of the filter box. */
  filterLabel: string;
  query: string;
  onQueryChange: (query: string) => void;
  /** After the filter box on its row (a count, a Clear button). */
  filterEnd?: ReactNode;
  /** Said at the top of the list (nothing matches, nobody to choose), as a status. */
  empty?: ReactNode;
  /** The list: `PickerGroup`s of `PickerRow`s. It is the only part that scrolls. */
  children?: ReactNode;
  /** Under the list, always visible. */
  footer?: ReactNode;
  busy?: boolean;
}

/**
 * The trigger button and popup the timeline header's pickers share (014 Iterations, 015 People):
 * baby-ui's Popover with a filter row, one scrolling list and an optional footer. baby-ui has no
 * filtered checkbox picker, so this composition is ours. The popup mounts inside this component's own
 * root, so it stays under the header it opens from. The parent owns `open` and the query.
 */
export function PickerPopover({
  open,
  onOpenChange,
  text,
  count,
  glyph,
  ariaLabel,
  title,
  disabled,
  compact,
  label,
  filterLabel,
  query,
  onQueryChange,
  filterEnd,
  empty,
  children,
  footer,
  busy,
}: PickerPopoverProps) {
  const popupId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  return (
    <div ref={rootRef} className={s.root}>
      <Button
        ref={triggerRef}
        variant="secondary"
        compact={compact}
        haspopup="dialog"
        expanded={open}
        controls={open ? popupId : undefined}
        ariaLabel={ariaLabel}
        title={title}
        disabled={disabled}
        onClick={() => onOpenChange?.(!open)}
      >
        {glyph && <Glyph name={glyph} size={14} />}
        <span className={s.text}>{text}</span>
        {count !== undefined && (
          <Badge tone="count" size="sm">
            {count}
          </Badge>
        )}
        <Glyph name="chevron-down" size={14} />
      </Button>
      {/* Mounted only while open: it leaves at once, as the old panels did. */}
      {open && (
        <Popover
          open
          onOpenChange={(next, details) => {
            // The trigger toggles itself: its own press is not an "outside" one.
            if (
              !next &&
              details.event.target instanceof Node &&
              triggerRef.current?.contains(details.event.target)
            )
              return;
            onOpenChange?.(next);
          }}
        >
          <PopoverContent
            ref={popupRef}
            id={popupId}
            anchor={triggerRef}
            container={rootRef}
            align="start"
            className={s.popup}
            aria-label={label}
            aria-busy={busy || undefined}
            // The filter has the focus on open; Escape gives it back to the trigger, a click elsewhere keeps the focus there.
            initialFocus={() =>
              popupRef.current?.querySelector<HTMLInputElement>("input[type=search]") ?? true
            }
            finalFocus={(type) => (type === "keyboard" ? triggerRef.current : false)}
          >
            <div className={s.filter}>
              <div className={s.search}>
                <SearchField
                  label={filterLabel}
                  compact
                  value={query}
                  onValueChange={onQueryChange}
                />
              </div>
              {filterEnd}
            </div>
            <div className={s.list}>
              {empty && (
                <p className={s.empty} role="status">
                  {empty}
                </p>
              )}
              {children}
            </div>
            {footer && <div className={s.footer}>{footer}</div>}
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
