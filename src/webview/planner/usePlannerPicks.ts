// The cards picked with Shift + click (033 FR-009; old `usePlannerPicks`): kept while they are on the plan, Esc clears them.
import { useCallback, useEffect, useMemo, useState } from "react";
import { clearPicks, keepPicks, togglePick } from "../../core/planner/picks.ts";

export interface PlannerPicks {
  picked: ReadonlySet<number>;
  /** Shift + click on a card. */
  toggle: (id: number) => void;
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
    (id: number): void => {
      setState({ release: releaseKey, picked: togglePick(picked, id) });
    },
    [releaseKey, picked],
  );
  const clear = useCallback((): void => {
    setState((old) => (old.picked.size ? { ...old, picked: clearPicks() } : old));
  }, []);
  const any = picked.size > 0;
  useEffect(() => {
    if (!any) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      const target = event.target instanceof Element ? event.target : undefined;
      // The search box and the dialogs handle their own Esc.
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !target?.closest('input, textarea, [role="dialog"]')
      )
        clear();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [any, clear]);
  return { picked, toggle, clear };
}
