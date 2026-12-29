import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import { pointAnchor } from "../LinkCard/LinkCard.tsx";
import { Popover, PopoverContent } from "../ui/popover/popover.tsx";
import s from "./LockedHint.module.css";

export const LOCKED_HINT_MS = 4000;
const TEXT = "The plan is locked";

export interface LockedHintProps {
  /** Where the pointer was, in viewport coordinates. A new object is a new hint: the time starts again. */
  point: { x: number; y: number } | null;
  open: boolean;
  /** "Edit plan": unlock. The caller closes the hint when the lock changes. */
  onEdit: () => void;
  /** Escape, a press outside, or the time is up. */
  onClose: () => void;
  /** How long it stays, in ms (`Infinity`: until closed). */
  duration?: number;
}

/** The hint at the pointer of a drag on a locked plan: it takes no focus and is announced to screen readers. */
export function LockedHint({
  point,
  open,
  onEdit,
  onClose,
  duration = LOCKED_HINT_MS,
}: LockedHintProps) {
  const shown = open && point !== null;
  // The live region is always there and filled after it: a region that mounts with its text is not read.
  // Its place also gives the portalled hint the tokens of the themed ancestor (Storybook).
  const region = useRef<HTMLSpanElement>(null);
  const [themed, setThemed] = useState<HTMLElement | undefined>();
  const [ready, setReady] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const left = useRef(duration);
  const close = useRef(onClose);
  close.current = onClose;
  const anchor = useMemo(() => (point ? pointAnchor(point) : null), [point]);

  useEffect(() => {
    setThemed(region.current?.closest<HTMLElement>('[class*="bu-theme-"]') ?? undefined);
    // Base UI does not animate a popover that mounts already open: the first render is closed.
    setReady(shown);
    if (!shown) {
      setHovered(false);
      setFocused(false);
    }
  }, [shown]);

  // Declared before the timer: a new hint gets the whole time.
  useEffect(() => {
    left.current = duration;
  }, [shown, point, duration]);

  const paused = hovered || focused;
  useEffect(() => {
    if (!shown || paused || !Number.isFinite(left.current)) return;
    const since = Date.now();
    const timer = setTimeout(() => close.current(), left.current);
    return () => {
      clearTimeout(timer);
      left.current -= Date.now() - since;
    };
  }, [shown, paused, point, duration]);

  return (
    <>
      <span ref={region} role="status" className={s.live}>
        {shown && ready ? TEXT : ""}
      </span>
      {anchor && (
        <Popover
          open={shown && ready}
          onOpenChange={(next, details) => {
            if (!next && (details.reason === "escape-key" || details.reason === "outside-press"))
              close.current();
          }}
        >
          <PopoverContent
            anchor={anchor}
            align="start"
            sideOffset={8}
            initialFocus={false}
            finalFocus={false}
            className={s.popup}
            aria-label={TEXT}
            onPointerEnter={() => setHovered(true)}
            onPointerLeave={() => setHovered(false)}
            onFocus={() => setFocused(true)}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
            }}
            {...(themed ? { container: themed } : {})}
          >
            <div className={s.hint}>
              <Glyph name="lock" size={16} />
              <span>{TEXT}</span>
              <Button compact onClick={onEdit}>
                Edit plan
              </Button>
            </div>
          </PopoverContent>
        </Popover>
      )}
    </>
  );
}
