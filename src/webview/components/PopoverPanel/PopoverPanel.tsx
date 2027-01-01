import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Popover, PopoverContent } from "../ui/popover/popover.tsx";
import s from "./PopoverPanel.module.css";

export interface PopoverPanelProps {
  open: boolean;
  /** Asked to close (Escape, a press outside) or, from the trigger, never: its own press does not reach it. */
  onOpenChange?: (open: boolean) => void;
  /** The trigger the panel hangs from. A press on it is not an "outside" press: it toggles itself. */
  anchor: RefObject<HTMLElement | null>;
  /** What Escape gives the focus back to (default: `anchor`). */
  returnFocus?: RefObject<HTMLElement | null>;
  /** The gap under the anchor, in px (default 4). */
  sideOffset?: number;
  /** Where the panel mounts (default: the page's body); give the trigger's own root to keep it under its header. */
  container?: RefObject<HTMLElement | null>;
  id?: string;
  /** The accessible name of the panel (a dialog). */
  label: string;
  busy?: boolean;
  /** The element that has the focus on open (default: the first one the panel finds). */
  initialFocus?: (panel: HTMLElement | null) => HTMLElement | null | undefined;
  /** Sets the width, padding and gap; `--panel-max` sets the tallest it grows (default: the room the viewport leaves). */
  className?: string;
  /** A view-options panel (var(--overlay) wide) or a legend (var(--sheet)), with no padding of its own: the content has it. */
  size?: "options" | "legend";
  /** Where the panel sits along the trigger's edge. */
  align?: "start" | "center" | "end";
  /** Above the body, always visible. */
  header?: ReactNode;
  /** The only part that scrolls. */
  children?: ReactNode;
  /** Under the body, always visible. */
  footer?: ReactNode;
}

/**
 * The popup the pickers, the legends, the view options and the Capacity settings share: baby-ui's Popover under a trigger, with a header,
 * one scrolling body and a footer. The parent owns `open`; the popup enters and leaves with the kit's transition, and is in the page only until it has left.
 */
export function PopoverPanel({
  open,
  onOpenChange,
  anchor,
  returnFocus,
  sideOffset,
  container,
  id,
  label,
  busy,
  initialFocus,
  className,
  align = "start",
  size,
  header,
  children,
  footer,
}: PopoverPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  // Base UI does not animate a popover that mounts already open: the first render is closed, so it always enters.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <Popover
      open={open && ready}
      onOpenChange={(next, details) => {
        const target = details.event.target;
        if (!next && target instanceof Node) {
          // The trigger toggles itself: its own press is not an "outside" one.
          if (anchor.current?.contains(target)) return;
        }
        onOpenChange?.(next);
      }}
    >
      <PopoverContent
        ref={panelRef}
        id={id}
        anchor={anchor}
        {...(container ? { container } : {})}
        align={align}
        {...(sideOffset === undefined ? {} : { sideOffset })}
        className={[s.panel, size && s[size], className].filter(Boolean).join(" ")}
        aria-label={label}
        aria-busy={busy || undefined}
        // Escape gives the focus back to the trigger; a click elsewhere keeps it where it went.
        initialFocus={() => initialFocus?.(panelRef.current) ?? true}
        finalFocus={(type) => (type === "keyboard" ? (returnFocus ?? anchor).current : false)}
      >
        {header && <div className={s.header}>{header}</div>}
        <div className={s.body}>{children}</div>
        {footer && <div className={s.footer}>{footer}</div>}
      </PopoverContent>
    </Popover>
  );
}
