import { useCallback, useEffect, useRef, useState } from "react";
import type { Day } from "../../../core/planner/dates.ts";
import { PINNED_MIN_W, TEAM_COL_W } from "../../../core/planner/geometry.ts";
import { clampLabelWidth } from "../../../core/timeline/labelWidth.ts";
import { useLiveLabelWidth } from "../../useLiveLabelWidth.ts";
import type { SharedModel } from "./model.ts";

/** The people column's width, the panel it is clamped to, and the scroll container the cards are fitted to. */
export function useBoardLayout(
  model: SharedModel | undefined,
  labelWidth: number | undefined,
  x: (day: Day) => number,
) {
  // The people column: its width while the pointer drags, the panel it is clamped to.
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const [panelWidth, setPanelWidth] = useState(() => window.innerWidth);
  const [labelW, setLabelW] = useState(labelWidth ?? PINNED_MIN_W);
  // The width when no drag is on: the root's `--label-width`, which every element inherits, changes with this one only.
  const [settledW, setSettledW] = useState(labelW);
  const settleLabelW = useCallback((w: number): void => {
    setLabelW(w);
    setSettledW(w);
  }, []);
  useEffect(() => settleLabelW(labelWidth ?? PINNED_MIN_W), [labelWidth, settleLabelW]);
  useEffect(() => {
    const el = rootEl;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setPanelWidth(el.clientWidth || window.innerWidth));
    ro.observe(el);
    setPanelWidth(el.clientWidth || window.innerWidth);
    return () => ro.disconnect();
  }, [rootEl]);

  // The scroll container the board sits in: cards are fitted to its view again when it scrolls (or resizes).
  const [scroller, setScroller] = useState<HTMLElement | null>(null);
  const [, setView] = useState(0);
  const cardsOpen = useRef(false);
  useEffect(() => {
    let el = rootEl?.parentElement ?? null;
    while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowX)) el = el.parentElement;
    setScroller(el);
    if (!el) return;
    const again = (): void => {
      if (cardsOpen.current) setView((n) => n + 1);
    };
    el.addEventListener("scroll", again, { passive: true });
    return () => el.removeEventListener("scroll", again);
  }, [rootEl]);

  const labelPx = clampLabelWidth(labelW, panelWidth, PINNED_MIN_W);
  const settledPx = clampLabelWidth(settledW, panelWidth, PINNED_MIN_W);
  const liveBoard = useLiveLabelWidth(labelPx - TEAM_COL_W, settledPx - TEAM_COL_W);
  // Read when a card is placed: a new width leaves `fit`, and so every section's props, as they were.
  const labelNow = useRef(labelPx);
  labelNow.current = labelPx;
  const daysW = model ? x(model.to + 1) : 0;
  /** A card's left, kept inside the part of the days area that is on screen (the scroll container's view). */
  const fit = useCallback(
    (left: number, cardW: number): number => {
      const el = scroller;
      const first = el ? el.scrollLeft : 0;
      const right = el ? first + el.clientWidth - labelNow.current : daysW;
      return Math.max(first, 0, Math.min(left, Math.min(daysW, right) - cardW - 8));
    },
    [scroller, daysW],
  );
  return {
    rootEl,
    setRootEl,
    panelWidth,
    setLabelW,
    settleLabelW,
    labelPx,
    settledPx,
    liveBoard,
    daysW,
    scroller,
    cardsOpen,
    fit,
  };
}
