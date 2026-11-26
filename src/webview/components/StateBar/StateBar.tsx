import * as RadixTooltip from "@radix-ui/react-tooltip";
import { useState } from "react";
import type { StateBarModel, StateOption } from "../../detailsProtocol.ts";
import { cx } from "../cx.ts";
import { StateMarker } from "../StateMarker/StateMarker.tsx";
import { Tooltip } from "../Tooltip/Tooltip.tsx";
import type { Category, StateInfo } from "../types.ts";
import s from "./StateBar.module.css";

const TOOLTIP_DELAY_MS = 250;
const CATEGORIES: readonly string[] = [
  "Proposed",
  "InProgress",
  "Resolved",
  "Completed",
  "Removed",
];

/** A category the ring does not know, or a state with no colour, is drawn as unknown. */
function toInfo(o: StateOption): StateInfo {
  const known = CATEGORIES.includes(o.category) && o.color !== undefined;
  const category: Category = known ? (o.category as Category) : "Unknown";
  return o.color === undefined || !known
    ? { name: o.name, category }
    : { name: o.name, category, color: o.color };
}

export interface StateBarProps extends Pick<StateBarModel, "states"> {
  /** A click on a state other than the current one. */
  onMove?: (state: string) => void;
  /** Draws this state as hovered, with its tooltip open (stories, canvas). */
  hovered?: string;
}

export function StateBar({ states, onMove, hovered }: StateBarProps) {
  // The bubble is portalled; its tokens come from the nearest themed ancestor.
  const [themed, setThemed] = useState<HTMLElement | null>(null);
  return (
    <RadixTooltip.Provider delayDuration={TOOLTIP_DELAY_MS} disableHoverableContent>
      <div
        className={s.rail}
        role="group"
        aria-label="State"
        ref={(el) => setThemed(el?.closest<HTMLElement>('[class*="bu-theme-"]') ?? null)}
      >
        {states.map((o) => (
          <RadixTooltip.Root key={o.name} {...(hovered === o.name ? { open: true } : {})}>
            <RadixTooltip.Trigger asChild>
              <button
                type="button"
                className={cx(s.seg, o.current && s.cur, hovered === o.name && s.hov)}
                aria-current={o.current ? "true" : undefined}
                onClick={o.current ? undefined : () => onMove?.(o.name)}
              >
                <StateMarker state={toInfo(o)} ringOnly size="sm" />
                {o.name}
              </button>
            </RadixTooltip.Trigger>
            <RadixTooltip.Portal {...(themed ? { container: themed } : {})}>
              <RadixTooltip.Content
                side="bottom"
                align="center"
                sideOffset={4}
                collisionPadding={8}
              >
                <Tooltip>{o.tooltip}</Tooltip>
              </RadixTooltip.Content>
            </RadixTooltip.Portal>
          </RadixTooltip.Root>
        ))}
      </div>
    </RadixTooltip.Provider>
  );
}
