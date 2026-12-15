import * as RadixPopover from "@radix-ui/react-popover";
import { useCallback, useState, type ReactElement, type ReactNode } from "react";
import s from "./DaysOffCalendar.module.css";

export interface DaysOffPopoverProps {
  /** The calendar is drawn next to the trigger. */
  open: boolean;
  /** Escape in the panel. */
  onClose: () => void;
  /** The button that toggles it: the panel anchors to it (to its right, top aligned, kept in the view). */
  children: ReactElement;
  /** The calendar. */
  content: ReactNode;
}

/**
 * Anchors a person's days-off calendar to the button that opens it. The shared `HoverPopover` opens on hover and
 * fixes a 300 px card, so this is the Radix popover it builds on: it flips and shifts to stay in the view, and it
 * never takes focus or closes on an outside click (the button toggles it; Done and Esc close it).
 */
export function DaysOffPopover({ open, onClose, children, content }: DaysOffPopoverProps) {
  // The card is portalled; its tokens come from the nearest themed ancestor (Storybook), else the body.
  const [themed, setThemed] = useState<HTMLElement | null>(null);
  const anchorRef = useCallback((el: HTMLElement | null) => {
    setThemed(el?.closest<HTMLElement>('[class*="bu-theme-"]') ?? null);
  }, []);
  return (
    <RadixPopover.Root open={open}>
      <RadixPopover.Anchor asChild>
        <span className={s.anchor} ref={anchorRef}>
          {children}
        </span>
      </RadixPopover.Anchor>
      {open && (
        <RadixPopover.Portal {...(themed ? { container: themed } : {})}>
          <RadixPopover.Content
            side="right"
            align="start"
            sideOffset={8}
            collisionPadding={8}
            className={s.floating}
            onOpenAutoFocus={(e) => e.preventDefault()}
            onCloseAutoFocus={(e) => e.preventDefault()}
            onInteractOutside={(e) => e.preventDefault()}
            onEscapeKeyDown={onClose}
          >
            {content}
          </RadixPopover.Content>
        </RadixPopover.Portal>
      )}
    </RadixPopover.Root>
  );
}
