import { useId, useLayoutEffect, useState } from "react";

/** On the elements that use `--label-width` in their CSS: they take the live width while the column is dragged. */
export const LABEL_EDGE = { "data-label-edge": "" } as const;

/**
 * The width of a board's label column while it is dragged. `--label-width` on the root is inherited, so each change of
 * it restyles every element of the board (70–110 ms on a large one). While `live` differs from `settled` (the root's
 * value), one stylesheet rule gives the live width, as `--live-label-width` (not inherited, `board.module.css`), to the
 * `LABEL_EDGE` elements only. Returns the attribute of the board's root.
 */
export function useLiveLabelWidth(live: number, settled: number): { "data-label-board": string } {
  const id = useId();
  // A constructed sheet: the page's CSP allows no inline <style>. None on the server.
  const [sheet] = useState(() =>
    typeof CSSStyleSheet === "undefined" ? undefined : new CSSStyleSheet(),
  );
  useLayoutEffect(() => {
    if (!sheet) return;
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    return () => {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
    };
  }, [sheet]);
  useLayoutEffect(() => {
    if (!sheet) return;
    const rule = sheet.cssRules[0] as CSSStyleRule | undefined;
    if (live === settled) {
      if (rule) sheet.deleteRule(0);
      return;
    }
    const value = `${String(live)}px`;
    if (rule) rule.style.setProperty("--live-label-width", value);
    else
      sheet.insertRule(
        `[data-label-board="${id}"] [data-label-edge] { --live-label-width: ${value}; }`,
      );
  }, [sheet, id, live, settled]);
  return { "data-label-board": id };
}
