import { useCallback, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Popover, PopoverContent } from "../ui/popover/popover.tsx";
import s from "./DaysOffCalendar.module.css";

export interface DaysOffPopoverProps {
  /** The calendar is drawn next to the trigger. */
  open: boolean;
  /** Escape in the panel. */
  onClose: () => void;
  /** The button that toggles it: the panel anchors to it (to its right, or under it when there is no room). */
  children: ReactElement;
  /** The calendar. */
  content: ReactNode;
}

/**
 * Anchors a person's days-off calendar to the button that opens it, on baby-ui's Popover: it flips and shifts to
 * stay in the view. It never takes focus or closes on an outside click (the button toggles it; Save, Cancel and Esc
 * close it). The surface is the popover's own: the calendar is transparent on it.
 */
export function DaysOffPopover({ open, onClose, children, content }: DaysOffPopoverProps) {
  // The card is portalled; its tokens come from the nearest themed ancestor (Storybook), else the body.
  const [themed, setThemed] = useState<HTMLElement | null>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const anchorRef = useCallback((el: HTMLElement | null) => {
    anchor.current = el;
    setThemed(el?.closest<HTMLElement>('[class*="bu-theme-"]') ?? null);
  }, []);
  return (
    <Popover
      open={open}
      onOpenChange={(next, details) => {
        if (!next && details.reason === "escape-key") onClose();
      }}
    >
      <span className={s.anchor} ref={anchorRef}>
        {children}
      </span>
      <PopoverContent
        anchor={anchor}
        {...(themed ? { container: themed } : {})}
        side="right"
        align="start"
        sideOffset={8}
        initialFocus={false}
        finalFocus={false}
        className="w-auto"
      >
        {content}
      </PopoverContent>
    </Popover>
  );
}
