import { useEffect, useRef, type Dispatch, type RefObject, type SetStateAction } from "react";
import type { Day } from "../../../core/planner/dates.ts";
import { NO_WHEEL, wheelEvent, type RepeatKey, type WheelState } from "./barGesture.ts";
import { dayInLane, type BarAddress, type BarEdits, type RepeatAim } from "./shared.ts";

/** The wheel on the bars (FR-007): one native listener on the board. */
export function useWheelEdit(
  rootEl: HTMLDivElement | null,
  live: RefObject<{ key: RepeatKey; from: Day; pxPerDay: number }>,
  editBars: RefObject<BarEdits | undefined>,
  setAim: Dispatch<SetStateAction<RepeatAim | undefined>>,
) {
  // The wheel (FR-007): one native listener for all bars; the gesture's owner is kept between events.
  const wheel = useRef<{ state: WheelState; target: [BarAddress, string] | undefined }>({
    state: NO_WHEEL,
    target: undefined,
  });
  useEffect(() => {
    const el = rootEl;
    if (!el) return;
    const onWheel = (e: WheelEvent): void => {
      const hit = e.target instanceof Element ? e.target : undefined;
      const overBar = hit?.closest<HTMLElement>("[data-bar]");
      const part = hit?.closest<HTMLElement>("[data-activity][data-person]");
      const ctrl = e.ctrlKey || e.metaKey;
      const key = live.current.key;
      // Over a bar, Ctrl + wheel (a pinch too) never zooms the page, and Shift + wheel never pans when Shift repeats.
      if (overBar && (ctrl || (e.shiftKey && key === "shift"))) e.preventDefault();
      const writable = part?.closest("[data-writable]") != null;
      const out = wheelEvent(wheel.current.state, {
        at: e.timeStamp,
        deltaX: e.deltaX,
        deltaY: e.deltaY,
        deltaMode: e.deltaMode,
        shift: e.shiftKey,
        ctrl,
        alt: e.altKey,
        repeatKey: key,
        onActivity: writable && editBars.current !== undefined,
      });
      wheel.current.state = out.state;
      // The gesture stays on the activity it started on.
      if (out.fresh)
        wheel.current.target =
          out.action === "edit" && part
            ? [
                {
                  personId: part.dataset["person"] ?? "",
                  teamId: part.dataset["team"] ?? "",
                  sprintId: part.dataset["sprint"] ?? "",
                },
                part.dataset["activity"] ?? "",
              ]
            : undefined;
      const target = wheel.current.target;
      if (out.action !== "edit" || !target) return;
      e.preventDefault();
      e.stopPropagation();
      if (out.notches === 0) return;
      const lane = (part ?? overBar)?.closest("[data-bar]")?.parentElement;
      const day = lane
        ? dayInLane(lane, e.clientX, live.current.from, live.current.pxPerDay)
        : undefined;
      editBars.current?.step(target[0], target[1], out.notches, out.repeat ? day : undefined);
      if (out.repeat) setAim((cur) => (cur ? { ...cur, sign: out.notches > 0 ? 1 : -1 } : cur));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [rootEl]);
}
