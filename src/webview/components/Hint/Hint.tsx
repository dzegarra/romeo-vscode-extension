import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import { cloneElement, useId, useState, type ReactElement, type ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipProvider } from "../ui/tooltip/tooltip.tsx";

export const TOOLTIP_DELAY_MS = 250;

/** The bubble's own classes: the raised fill, never wider than the overlay width. */
export const HINT_CLASS = "max-w-(--overlay) bg-raised text-foreground";

export interface HintProps {
  /** What the bubble says. */
  text: ReactNode;
  /** The one element that opens it on hover and focus (it must be focusable to reach a keyboard). */
  children: ReactElement<{ "aria-describedby"?: string }>;
  /** Draws the bubble open (stories, canvas). */
  open?: boolean;
  /** Keeps the bubble closed, with the element as it is (no remount). */
  disabled?: boolean;
  /** How long the pointer rests before the bubble opens, in ms (default 250). */
  delay?: number;
  /** Where the bubble sits along the element: `start` (default), or `center` under a segment. */
  align?: "start" | "center";
}

/** baby-ui `tooltip` on the child itself: opens below, start-aligned by default, on hover and at once on focus. */
export function Hint({
  text,
  children,
  open,
  disabled = false,
  delay = TOOLTIP_DELAY_MS,
  align = "start",
}: HintProps) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const isOpen = !disabled && (open === true || shown);
  return (
    <TooltipProvider delay={delay}>
      <Tooltip
        disableHoverablePopup
        disabled={disabled}
        onOpenChange={setShown}
        {...(open && !disabled ? { open: true } : {})}
      >
        {/* The primitive trigger, not the kit's: that one adds a class to the child. */}
        <TooltipPrimitive.Trigger
          delay={delay}
          render={cloneElement(children, isOpen ? { "aria-describedby": id } : {})}
        />
        <TooltipContent
          id={id}
          role="tooltip"
          side="bottom"
          align={align}
          sideOffset={6}
          className={HINT_CLASS}
        >
          {text}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
