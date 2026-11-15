import { StateMarker } from "../StateMarker/StateMarker.tsx";
import { Tooltip } from "../Tooltip/Tooltip.tsx";
import type { Predecessor } from "../types.ts";
import s from "./WaitingTooltip.module.css";

export interface WaitingTooltipProps {
  predecessors: Predecessor[];
}

/** What a waiting card waits for: each open predecessor with its state (004/FR-019). */
export function WaitingTooltip({ predecessors }: WaitingTooltipProps) {
  return (
    <Tooltip>
      <span className={s.root}>
        <span className={s.title}>Waiting for</span>
        {predecessors.map((p) => (
          <span key={p.id} className={s.row}>
            <StateMarker state={p.state} ringOnly size="sm" />
            <span className={s.id}>#{p.id}</span>
            <span className={s.name}>{p.title}</span>
            <span className={s.state}>{p.state.name}</span>
          </span>
        ))}
      </span>
    </Tooltip>
  );
}
