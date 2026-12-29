import { useEffect } from "react";

/** Movement (px) from the press before it counts as a drag. */
export const DRAG_THRESHOLD = 4;

/** Elements that keep their own pointer behaviour: a press on them never starts a pan. */
const NO_DRAG_SELECTOR = [
  "button",
  "a",
  "input",
  "select",
  "textarea",
  "[role=button]",
  "[role=separator]",
  "[role=img]", // RefBadge
  "[role=dialog]",
  "[role=menu]",
  "[role=listbox]",
  "[role=tooltip]",
  ".tl-resize",
  "[data-pinned]", // the left column does not move with the days
].join(",");

export function exceedsThreshold(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) > DRAG_THRESHOLD;
}

export function canStartDrag(target: Element | null): boolean {
  return !target?.closest(NO_DRAG_SELECTOR);
}

/** Drag with a mouse to pan the element on both axes. Touch and pen scroll natively. */
export function useDragPan(el: HTMLElement | null): void {
  useEffect(() => {
    if (!el) return;
    let start: { id: number; x: number; y: number; left: number; top: number } | undefined;
    let dragging = false;

    const end = () => {
      if (dragging) {
        // The click that ends the drag must not toggle anything.
        const swallow = (e: Event) => e.stopPropagation();
        el.addEventListener("click", swallow, { capture: true, once: true });
        setTimeout(() => el.removeEventListener("click", swallow, { capture: true }), 0);
        document.body.classList.remove("tl-panning");
        document.removeEventListener("selectstart", noSelect);
      }
      dragging = false;
      start = undefined;
    };
    const noSelect = (e: Event) => e.preventDefault();

    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      if (!canStartDrag(e.target as Element | null)) return;
      start = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        left: el.scrollLeft,
        top: el.scrollTop,
      };
    };
    const onMove = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!dragging) {
        if (!exceedsThreshold(dx, dy)) return;
        dragging = true;
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          // The pointer may be gone already.
        }
        document.body.classList.add("tl-panning");
        document.addEventListener("selectstart", noSelect);
      }
      el.scrollLeft = start.left - dx;
      el.scrollTop = start.top - dy;
    };
    const onUp = (e: PointerEvent) => {
      if (start && e.pointerId === start.id) end();
    };

    // The hand cursor (`board.module.css`).
    el.dataset["pan"] = "";
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    return () => {
      delete el.dataset["pan"];
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      end();
    };
  }, [el]);
}
