import * as RadixTooltip from "@radix-ui/react-tooltip";
import { useState, type ReactElement, type ReactNode } from "react";
import { Tooltip } from "./Tooltip.tsx";
import s from "./Tooltip.module.css";

const TOOLTIP_DELAY_MS = 250;

export interface HintProps {
  /** What the bubble says. */
  text: ReactNode;
  /** The one element that opens it on hover and focus (it must be focusable to reach a keyboard). */
  children: ReactElement;
  /** Draws the bubble open (stories, canvas). */
  open?: boolean;
  /** How long the pointer rests before the bubble opens, in ms (default 250). */
  delay?: number;
}

/** The approved `Tooltip` bubble on a Radix trigger: opens on hover and on focus. */
export function Hint({ text, children, open, delay = TOOLTIP_DELAY_MS }: HintProps) {
  // The bubble is portalled; its tokens come from the nearest themed ancestor.
  const [themed, setThemed] = useState<HTMLElement | null>(null);
  return (
    <RadixTooltip.Provider delayDuration={delay} disableHoverableContent>
      <RadixTooltip.Root {...(open ? { open: true } : {})}>
        <RadixTooltip.Trigger
          asChild
          ref={(el: HTMLElement | null) =>
            setThemed(el?.closest<HTMLElement>('[class*="bu-theme-"]') ?? null)
          }
        >
          {children}
        </RadixTooltip.Trigger>
        <RadixTooltip.Portal {...(themed ? { container: themed } : {})}>
          <RadixTooltip.Content
            className={s.layer}
            side="bottom"
            align="start"
            sideOffset={4}
            collisionPadding={8}
          >
            <Tooltip>{text}</Tooltip>
          </RadixTooltip.Content>
        </RadixTooltip.Portal>
      </RadixTooltip.Root>
    </RadixTooltip.Provider>
  );
}
