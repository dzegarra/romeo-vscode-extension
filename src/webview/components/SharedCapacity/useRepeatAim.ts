import { useEffect, useState, type RefObject } from "react";
import type { Day } from "../../../core/planner/dates.ts";
import { repeatHeld, type RepeatKey } from "./barGesture.ts";
import { barKey, dayInLane, type RepeatAim } from "./shared.ts";

/** What the pointer is over and whether the repeat's key is down (FR-009). */
export function useRepeatAim(
  rootEl: HTMLDivElement | null,
  live: RefObject<{ key: RepeatKey; from: Day; pxPerDay: number }>,
  initialAim: RepeatAim | undefined,
) {
  const [aim, setAim] = useState<RepeatAim | undefined>(initialAim);
  const [held, setHeld] = useState(initialAim !== undefined);
  // The repeat's aim (FR-009): the activity or boundary under the pointer, and whether the modifier is down.
  useEffect(() => {
    const el = rootEl;
    if (!el) return;
    const flags = (e: globalThis.KeyboardEvent | globalThis.PointerEvent | WheelEvent): void =>
      setHeld(
        repeatHeld(live.current.key, {
          ctrl: e.ctrlKey || e.metaKey,
          alt: e.altKey,
          shift: e.shiftKey,
        }),
      );
    const onMove = (e: globalThis.PointerEvent): void => {
      flags(e);
      const hit = e.target instanceof Element ? e.target : undefined;
      const spot = hit?.closest<HTMLElement>(
        "[data-activity][data-person],[data-boundary][data-person]",
      );
      const bar = spot?.closest<HTMLElement>("[data-writable]");
      const lane = bar?.parentElement;
      if (!spot || !bar || !lane) return setAim((cur) => (cur?.frozen ? cur : undefined));
      const activities =
        spot.dataset["activity"] !== undefined
          ? [spot.dataset["activity"]]
          : [spot.dataset["before"] ?? "", spot.dataset["after"] ?? ""];
      const next: RepeatAim = {
        bar: {
          personId: spot.dataset["person"] ?? "",
          teamId: spot.dataset["team"] ?? "",
          sprintId: spot.dataset["sprint"] ?? "",
        },
        activities,
        day: dayInLane(lane, e.clientX, live.current.from, live.current.pxPerDay),
      };
      setAim((cur) => {
        if (cur?.frozen) return cur;
        const same =
          cur &&
          barKey(cur.bar) === barKey(next.bar) &&
          cur.day === next.day &&
          cur.activities.join("|") === activities.join("|");
        return same ? cur : next;
      });
    };
    const onLeave = (): void => setAim((cur) => (cur?.frozen ? cur : undefined));
    const onKey = (e: globalThis.KeyboardEvent): void => flags(e);
    const onBlur = (): void => setHeld(false);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", onBlur);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", onBlur);
    };
  }, [rootEl]);
  return { aim, setAim, held };
}
