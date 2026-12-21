import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { usePresence } from "motion/react-sync";
import { Popover, PopoverContent } from "../ui/popover/popover.tsx";
import { cx } from "../cx.ts";
import s from "./SharedCapacity.module.css";

/**
 * The shell of the two editors of the board (a bar's exact hours, a days-off band) on baby-ui's popover, portalled as the
 * day card is. It hangs from an invisible anchor over what it edits; its first field takes the focus. Its parent draws it
 * inside `AnimatePresence`, which keeps it until the popover has left.
 */
export function EditorPopover({
  left,
  span,
  width,
  labelledBy,
  className,
  onCancel,
  closeOutside = false,
  onEnter,
  children,
}: {
  /** What it edits, in the row's px. */
  left: number;
  span: number;
  /** The card's width, when it is not the usual one. */
  width?: number;
  labelledBy: string;
  className?: string | undefined;
  /** Esc, and a click outside with `closeOutside`. */
  onCancel: () => void;
  closeOutside?: boolean;
  /** Enter in a field. */
  onEnter?: () => void;
  children: ReactNode;
}) {
  const [present, leave] = usePresence();
  // Base UI does not animate a popover that mounts already open: the first render is closed.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const anchor = useRef<HTMLElement | null>(null);
  const [themed, setThemed] = useState<HTMLElement | null>(null);
  const anchorRef = useCallback((el: HTMLElement | null) => {
    anchor.current = el;
    setThemed(el?.closest<HTMLElement>('[class*="bu-theme-"]') ?? null);
  }, []);
  return (
    <>
      <i ref={anchorRef} className={s.anchor} style={{ left, width: span }} aria-hidden />
      <Popover
        open={present && ready}
        onOpenChangeComplete={(open) => {
          if (!open && !present) leave();
        }}
        onOpenChange={(next, details) => {
          if (next) return;
          if (details.reason === "escape-key") onCancel();
          // A press on a bar opens that bar's own card.
          const on = details.event.target;
          if (
            closeOutside &&
            details.reason === "outside-press" &&
            !(on instanceof Element && on.closest("[data-bar]"))
          )
            onCancel();
        }}
      >
        <PopoverContent
          anchor={anchor}
          {...(themed ? { container: themed } : {})}
          side="bottom"
          align="start"
          sideOffset={4}
          initialFocus={false}
          finalFocus={false}
          aria-labelledby={labelledBy}
          className={cx(s.pop, className)}
          {...(width === undefined ? {} : { style: { width } })}
          onKeyDown={(e) => {
            if (!present) return;
            if (e.key === "Escape") {
              e.stopPropagation();
              onCancel();
            } else if (e.key === "Enter" && onEnter && e.target instanceof HTMLInputElement) {
              e.preventDefault();
              onEnter();
            }
          }}
        >
          {children}
        </PopoverContent>
      </Popover>
    </>
  );
}
