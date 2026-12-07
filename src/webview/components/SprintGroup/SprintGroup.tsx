import { AnimatePresence, motion } from "motion/react";
import {
  Children,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { FOLD } from "../../motion.tsx";
import { Button } from "../Button/Button.tsx";
import { Hint } from "../Tooltip/Hint.tsx";
import {
  SprintGroupHeader,
  teamsTip,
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
  /** The cards a folded lane hides (cards and closed): "N cards hidden" (031 FR-009). */
  hiddenCount?: number;
  /** Every card of the sprint is hidden by the filters: says so instead of "nothing assigned". */
  allHidden?: boolean;
  /** The cards the filters hide, for "N hidden by filters". */
  hiddenByFilters?: number;
  /** Opens the filter panel. */
  onShowHidden?: () => void;
}

/** Longest cascade (lead + 4 staggers + ROW_IN of motion.tsx, 310 ms) plus a margin, then the flag goes. */
const ENTER_MS = 450;

/** The lane colour (031 FR-001): the first team's own colour, else its palette slot. */
function laneColour(teams: SprintGroupProps["teams"]): string {
  const first = teams?.[0];
  if (!first) return "var(--accent)";
  return first.override ?? `var(--team-${first.colour})`;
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
  // The lane's 1 px top border sits above the header.
  const delta = el.getBoundingClientRect().top - line + el.clientTop;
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
  hiddenCount,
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
  // The stuck header is one line, shorter than at rest: a margin of the difference keeps the lane's
  // flow height, so nothing below it moves (and the stuck state cannot flip back at the page's end).
  const head = useRef<HTMLDivElement>(null);
  const restHeight = useRef(0);
  const [comp, setComp] = useState(0);
  useLayoutEffect(() => {
    const el = head.current;
    if (!el) return;
    if (!stuck) {
      restHeight.current = el.offsetHeight;
      setComp(0);
    } else setComp(Math.max(0, restHeight.current - el.offsetHeight));
  }, [stuck]);
  useEffect(() => {
    const el = head.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (!el.hasAttribute("data-stuck")) restHeight.current = el.offsetHeight;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // How the body enters (031 FR-014): "cascade" after the sprint's own toggle (header click, Space,
  // arrows: they all click the header), "together" after a bulk unfold (the collapsed prop changes
  // without a toggle). Never on the first render. Cleared once the motion is over, so cards a refresh
  // adds later never animate.
  const own = useRef(false);
  const [wasCollapsed, setWasCollapsed] = useState(header.collapsed);
  const [enter, setEnter] = useState<"cascade" | "together" | null>(null);
  if (wasCollapsed !== header.collapsed) {
    setWasCollapsed(header.collapsed);
    setEnter(header.collapsed ? null : own.current ? "cascade" : "together");
    own.current = false;
  }
  useEffect(() => {
    if (!enter) return;
    const timer = setTimeout(() => setEnter(null), ENTER_MS);
    return () => clearTimeout(timer);
  }, [enter]);
  const toggle = () => {
    own.current = true;
    if (stuck && !header.collapsed && stickyTop !== undefined && root.current)
      scrollToLine(root.current, stickyTop);
    header.onToggle?.();
  };
  const other = header.variant === "other";
  const teams = header.teams ?? [];
  const lane = { "--lane": laneColour(header.teams) } as CSSProperties;
  const edge = <span className={s.edge} aria-hidden="true" />;
  return (
    <li
      ref={root}
      className={s.root}
      style={lane}
      data-lane={other ? "other" : (header.status ?? "noDates")}
      role="treeitem"
      aria-level={1}
      aria-expanded={!header.collapsed}
      tabIndex={-1}
      aria-label={header.title}
    >
      <span ref={sentinel} className={s.sentinel} aria-hidden="true" />
      {other ? null : teams.length > 0 ? <Hint text={teamsTip(teams)}>{edge}</Hint> : edge}
      <div
        ref={head}
        className={s.head}
        {...(stickyTop === undefined ? {} : { "data-sticky": "", style: { top: stickyTop } })}
        {...(stuck ? { "data-stuck": "", style: { top: stickyTop, marginBottom: comp } } : {})}
      >
        <SprintGroupHeader {...header} onToggle={toggle} />
      </div>
      <AnimatePresence presenceAffectsLayout={false} initial={false}>
        {header.collapsed ? (
          hiddenCount ? (
            <motion.div key="folded" {...FOLD} className={s.note}>
              <div className={s.noteIn}>
                {hiddenCount === 1 ? "1 card hidden" : `${hiddenCount} cards hidden`}
              </div>
            </motion.div>
          ) : null
        ) : header.loading ? (
          <motion.div key="body" {...FOLD} className={s.note}>
            <div className={s.noteIn}>Loading cards…</div>
          </motion.div>
        ) : (
          <motion.div key="body" {...FOLD} className={s.body}>
            <div className={s.bodyIn}>
              {empty && !allHidden ? (
                <div className={s.empty}>Nothing assigned to you in this sprint.</div>
              ) : empty ? null : (
                <ul className={s.list} role="group" data-enter={enter ?? undefined}>
                  {children}
                </ul>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {allHidden && empty ? (
        <>
          <div className={s.empty}>Every card of this sprint is hidden by filters.</div>
          {hiddenByFilters ? (
            <div className={s.hiddenBtn}>
              <Button variant="ghost" block onClick={onShowHidden}>
                {`${hiddenByFilters} hidden by filters`}
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
    </li>
  );
}
