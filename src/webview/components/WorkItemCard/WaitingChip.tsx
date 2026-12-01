import * as RadixTooltip from "@radix-ui/react-tooltip";
import { useEffect, useState, type ReactNode } from "react";
import type { Predecessor } from "../types.ts";
import { WaitingTooltip } from "../WaitingTooltip/WaitingTooltip.tsx";
import s from "./WorkItemCard.module.css";

const TOOLTIP_DELAY_MS = 250;

/**
 * The waiting chip with what the card waits for (004/FR-019): a Radix tooltip that opens on hover
 * and while the card has keyboard focus (the chip itself is outside the tab order).
 */
export function WaitingChip({
  predecessors,
  cardFocused,
  children,
}: {
  predecessors: Predecessor[];
  cardFocused: boolean;
  children: ReactNode;
}) {
  const [hover, setHover] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  // The bubble is portalled; its tokens come from the nearest themed ancestor (Storybook scopes
  // them to a theme wrapper; the webview has them on the page root, so the body then).
  const [themed, setThemed] = useState<HTMLElement | null>(null);
  useEffect(() => setDismissed(false), [cardFocused]);
  const open = hover || (cardFocused && !dismissed);
  return (
    <RadixTooltip.Provider delayDuration={TOOLTIP_DELAY_MS} disableHoverableContent>
      <RadixTooltip.Root
        open={open}
        onOpenChange={(next) => {
          setHover(next);
          if (!next) setDismissed(true);
        }}
      >
        <RadixTooltip.Trigger asChild>
          <span
            className={s.waitTrigger}
            data-waiting-trigger=""
            ref={(el) => setThemed(el?.closest<HTMLElement>('[class*="bu-theme-"]') ?? null)}
          >
            {children}
          </span>
        </RadixTooltip.Trigger>
        <RadixTooltip.Portal {...(themed ? { container: themed } : {})}>
          <RadixTooltip.Content side="top" align="start" sideOffset={4} collisionPadding={8}>
            <WaitingTooltip predecessors={predecessors} />
          </RadixTooltip.Content>
        </RadixTooltip.Portal>
      </RadixTooltip.Root>
    </RadixTooltip.Provider>
  );
}
