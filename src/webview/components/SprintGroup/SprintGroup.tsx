import { AnimatePresence, motion } from "motion/react";
import { Children, useEffect, useRef, useState, type ReactNode } from "react";
import { FOLD } from "../../motion.tsx";
import { Button } from "../Button/Button.tsx";
import {
  SprintGroupHeader,
  type SprintGroupHeaderProps,
} from "../SprintGroupHeader/SprintGroupHeader.tsx";
import s from "./SprintGroup.module.css";

export interface SprintGroupProps extends SprintGroupHeaderProps {
  /** The open cards, in progress first, then the ClosedRow at the end. */
  children?: ReactNode;
  /**
   * The header sticks this many px below the top of the page (the height of the sticky toolbar)
   * until the next sprint pushes it up (019 FR-015). Absent: it scrolls with the list.
   */
  stickyTop?: number;
  /**
   * The working-on cards (here first, then worktrees) that stay under the header while the group is
   * folded (019 FR-006); not drawn while it is open (they are in `children`).
   */
  kept?: ReactNode;
  /** Every card of the sprint is hidden by the filters: says so instead of "nothing assigned". */
  allHidden?: boolean;
  /** The cards the filters hide, for "N hidden by filters". */
  hiddenByFilters?: number;
  /** Opens the filter panel. */
  onShowHidden?: () => void;
}

/** The nearest element that scrolls its content (stories); the page itself scrolls the viewport. */
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement)
    if (/auto|scroll|overlay/.test(getComputedStyle(p).overflowY)) return p;
  return null;
}

/**
 * Puts the sprint's place at the stick line, at once (no smooth scroll): the header of a stuck sprint
 * that folds would otherwise be pushed out of view by the shrinking sprint (019 FR-015).
 */
function scrollToLine(el: HTMLElement, top: number): void {
  const scroller = scrollParent(el);
  const line = (scroller?.getBoundingClientRect().top ?? 0) + top;
  const delta = el.getBoundingClientRect().top - line;
  if (Math.abs(delta) < 0.5) return;
  (scroller ?? el.ownerDocument.defaultView ?? window).scrollBy({
    top: delta,
    behavior: "instant",
  });
}

/**
 * True while the sprint's header is stuck under the toolbar: its sentinel (the header's place in the
 * flow) is above the stick line, however far (a jump scroll cannot skip it). Computed from the
 * positions on scroll (any scroller, passive), resize and a change of size of the sprint, once per
 * frame. Only used to dress the stuck header.
 */
function useStuck(top: number | undefined) {
  const sentinel = useRef<HTMLSpanElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const el = sentinel.current;
    if (top === undefined || !el) {
      setStuck(false);
      return;
    }
    const scroller = scrollParent(el);
    const view = el.ownerDocument.defaultView ?? window;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const line = (scroller?.getBoundingClientRect().top ?? 0) + top;
      setStuck(el.getBoundingClientRect().top < line);
    };
    const schedule = () => {
      if (!frame) frame = view.requestAnimationFrame(measure);
    };
    measure();
    // Capture: a scroll does not bubble, and the page or a story frame may be the one that scrolls.
    el.ownerDocument.addEventListener("scroll", schedule, { capture: true, passive: true });
    view.addEventListener("resize", schedule, { passive: true });
    const ro = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(schedule);
    ro?.observe(el.parentElement ?? el);
    // The list too: a sprint above that folds moves this one without a scroll.
    if (el.parentElement?.parentElement) ro?.observe(el.parentElement.parentElement);
    return () => {
      if (frame) view.cancelAnimationFrame(frame);
      el.ownerDocument.removeEventListener("scroll", schedule, { capture: true });
      view.removeEventListener("resize", schedule);
      ro?.disconnect();
    };
  }, [top]);
  return { sentinel, stuck };
}

/** A sprint (tree level 1): its header, then its cards directly (no state sections); an empty sprint says so and stays visible. */
export function SprintGroup({
  children,
  kept,
  stickyTop,
  allHidden,
  hiddenByFilters,
  onShowHidden,
  ...header
}: SprintGroupProps) {
  const empty = allHidden === true || Children.toArray(children).length === 0;
  const { sentinel, stuck } = useStuck(stickyTop);
  const root = useRef<HTMLLIElement>(null);
  // Folding a stuck header: the sprint's place goes to the stick line first, so the header stays
  // where it is while the cards fold away (a header at rest, an unfold: no scroll).
  const toggle = () => {
    if (stuck && !header.collapsed && stickyTop !== undefined && root.current)
      scrollToLine(root.current, stickyTop);
    header.onToggle?.();
  };
  return (
    <li
      ref={root}
      className={s.root}
      role="treeitem"
      aria-level={1}
      aria-expanded={!header.collapsed}
      tabIndex={-1}
      aria-label={header.title}
    >
      <span ref={sentinel} className={s.sentinel} aria-hidden="true" />
      <div
        className={s.head}
        {...(stickyTop === undefined ? {} : { "data-sticky": "", style: { top: stickyTop } })}
        {...(stuck ? { "data-stuck": "" } : {})}
      >
        <SprintGroupHeader {...header} onToggle={toggle} />
      </div>
      <AnimatePresence initial={false}>
        {header.collapsed ? (
          Children.toArray(kept).length > 0 ? (
            <motion.div key="kept" {...FOLD} className={`${s.body} ${s.kept}`}>
              <ul className={s.list} role="group">
                {kept}
              </ul>
            </motion.div>
          ) : null
        ) : (
          <motion.div key="body" {...FOLD} className={s.body}>
            {empty && !allHidden ? (
              <div className={s.empty}>Nothing assigned to you in this sprint.</div>
            ) : empty ? null : (
              <ul className={s.list} role="group">
                {children}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      {allHidden && empty ? (
        <>
          <div className={s.empty}>Every card of this sprint is hidden by filters.</div>
          {hiddenByFilters ? (
            <Button variant="ghost" block onClick={onShowHidden}>
              {`${hiddenByFilters} hidden by filters`}
            </Button>
          ) : null}
        </>
      ) : null}
    </li>
  );
}
