// The cards picked with Shift + click (033 FR-009; old `usePlannerPicks`): kept while they are on the plan. Esc clears
// them through the search's one listener (`useFind`).
import { useCallback, useMemo, useState } from "react";
import { clearPicks, keepPicks, togglePick } from "../../core/planner/picks.ts";

export interface PlannerPicks {
  picked: ReadonlySet<number>;
  /** Shift + click on a card. `chainCard`: the card whose chain is shown, picked too by the first pick (042/FR-011). */
  toggle: (id: number, chainCard?: number) => void;
  clear: () => void;
}

const NONE: ReadonlySet<number> = new Set();

/** `releaseKey`: another release starts with nothing picked; a reload keeps the ones still on the plan (`ids`). */
export function usePlannerPicks(releaseKey: string, ids: ReadonlySet<number>): PlannerPicks {
  const [state, setState] = useState<{ release: string; picked: ReadonlySet<number> }>({
    release: releaseKey,
    picked: NONE,
  });
  const current = state.release === releaseKey ? state.picked : NONE;
  const picked = useMemo(() => keepPicks(current, ids), [current, ids]);
  const toggle = useCallback(
    (id: number, chainCard?: number): void => {
      const first = chainCard !== undefined && ids.has(chainCard) ? chainCard : undefined;
      setState({ release: releaseKey, picked: togglePick(picked, id, first) });
    },
    [releaseKey, picked, ids],
  );
  const clear = useCallback((): void => {
    setState((old) => (old.picked.size ? { ...old, picked: clearPicks() } : old));
  }, []);
  return { picked, toggle, clear };
}
