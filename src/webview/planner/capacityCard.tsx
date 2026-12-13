import type { ReactNode } from "react";
import { CapacityBreakdownCard } from "../components/CapacityBreakdownCard/CapacityBreakdownCard.tsx";
import type { CapacityTip } from "./capacityBoard.ts";

/** What `HoverCardHost` draws for a meter. */
export interface CapacityCard {
  content: ReactNode;
  label: string;
}

/** The card of a person's meter, an activity bar or a By person piece (047); `tip.text` is the plain label. */
export function renderCapacityCard(tip: CapacityTip): CapacityCard {
  const who = tip.breakdown?.person ?? tip.activity?.activity ?? tip.piece?.person ?? "";
  return {
    label: tip.text || `Capacity of ${who}`,
    content: (
      <CapacityBreakdownCard
        meter={tip.meter}
        mode={tip.mode}
        units={tip.units}
        sprintName={tip.sprintName}
        activities={tip.activities}
        {...(tip.breakdown ? { breakdown: tip.breakdown } : {})}
        {...(tip.activity ? { activity: tip.activity } : {})}
        {...(tip.piece ? { piece: tip.piece } : {})}
        {...(tip.when === undefined ? {} : { when: tip.when })}
        {...(tip.velocitySprints === undefined ? {} : { velocitySprints: tip.velocitySprints })}
      />
    ),
  };
}
