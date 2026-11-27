import { useCallback, useEffect, useRef, useState } from "react";

/** The panel width below which the details page is narrow: the `@container` rule of page.css (012 T065). */
export const NARROW_BELOW = 560;

/**
 * `[ref, narrow]`: put `ref` on any element inside the panel (the `[data-panel]` root of
 * `DetailsLayout`); `narrow` is true while that panel is narrower than `below` px. It is the JS
 * twin of page.css's `@container (max-width: 559px)`, for what CSS cannot do (which buttons the
 * header draws). Without a panel or a ResizeObserver it stays false.
 */
export function useNarrow(below: number = NARROW_BELOW): [(el: Element | null) => void, boolean] {
  const [narrow, setNarrow] = useState(false);
  const stop = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => stop.current?.(), []);
  const ref = useCallback(
    (el: Element | null) => {
      stop.current?.();
      stop.current = undefined;
      const panel = el?.closest("[data-panel]");
      if (!panel || typeof ResizeObserver === "undefined") return;
      const measure = () => setNarrow(panel.clientWidth < below);
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(panel);
      stop.current = () => observer.disconnect();
    },
    [below],
  );
  return [ref, narrow];
}
