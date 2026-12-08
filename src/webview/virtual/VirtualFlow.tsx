import { useVirtualizer } from "@tanstack/react-virtual";
import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { OVERSCAN, shouldVirtualize } from "./threshold.ts";

export interface VirtualFlowProps<T> {
  items: readonly T[];
  itemKey: (item: T) => string;
  /** The element that scrolls; none yet: the list is drawn whole. */
  scroller: HTMLElement | null;
  /** The height a row is taken to have until it is measured. */
  estimate: number;
  render: (item: T, index: number) => ReactNode;
  /** The item holds the row with this id (a reveal scrolls to it before the page looks for it). */
  contains?: (item: T, id: string) => boolean;
  /** Extra space above an item (px), kept inside its measured box. */
  gapAbove?: (index: number) => number;
}

/** Fired on the scroller to bring a row that may not be mounted into the DOM (`detail`: the row's id). */
export const REVEAL_EVENT = "romeo-reveal";

/**
 * A list in the page's flow (037 FR-006): up to 100 items are drawn whole; past that only the items in view and a
 * margin are mounted, between two spacers, so sticky headers and the page's CSS work as they do whole. Rows are
 * measured as they mount (`measureElement`), as their heights differ (folded, unfolded, compact).
 */
export function VirtualFlow<T>(props: VirtualFlowProps<T>) {
  if (!props.scroller || !shouldVirtualize(props.items.length)) {
    return (
      <>
        {props.items.map((item, i) => (
          <Fragment key={props.itemKey(item)}>{props.render(item, i)}</Fragment>
        ))}
      </>
    );
  }
  return <Windowed {...props} scroller={props.scroller} />;
}

function Windowed<T>({
  items,
  itemKey,
  scroller,
  estimate,
  render,
  contains,
  gapAbove,
}: VirtualFlowProps<T> & { scroller: HTMLElement }) {
  const host = useRef<HTMLDivElement>(null);
  const [margin, setMargin] = useState(0);
  // Where the list starts in the scroller's content: it moves when what is above it is measured.
  useLayoutEffect(() => {
    const measure = () => {
      if (!host.current) return;
      const top =
        host.current.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop;
      setMargin((m) => (Math.abs(m - top) < 1 ? m : Math.round(top)));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    const content = scroller.firstElementChild;
    if (content) ro.observe(content);
    return () => ro.disconnect();
  });
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scroller,
    estimateSize: () => estimate,
    getItemKey: (i) => itemKey(items[i]!),
    overscan: OVERSCAN,
    scrollMargin: margin,
    measureElement: (el) => (el as HTMLElement).offsetHeight,
  });
  // A reveal asks for a row that may be unmounted: scroll to its item; the page looks again once it is there.
  useLayoutEffect(() => {
    if (!contains) return;
    const onReveal = (e: Event): void => {
      const id = (e as CustomEvent<string>).detail;
      const at = items.findIndex((item) => contains(item, id));
      if (at >= 0) virtualizer.scrollToIndex(at, { align: "center" });
    };
    scroller.addEventListener(REVEAL_EVENT, onReveal);
    return () => scroller.removeEventListener(REVEAL_EVENT, onReveal);
  }, [scroller, items, contains, virtualizer]);
  const shown = virtualizer.getVirtualItems();
  const first = shown[0];
  const last = shown[shown.length - 1];
  const before = first ? first.start - margin : 0;
  const after = last ? virtualizer.getTotalSize() - (last.end - margin) : 0;
  return (
    <div ref={host} style={{ paddingTop: before, paddingBottom: Math.max(0, after) }}>
      {shown.map((v) => (
        <div
          key={v.key}
          ref={virtualizer.measureElement}
          data-index={v.index}
          // As wide as the row (it is wider than the scroller): its sticky label stays inside this box.
          style={{
            width: "max-content",
            minWidth: "100%",
            display: "flow-root",
            ...(gapAbove && gapAbove(v.index) > 0 ? { paddingTop: gapAbove(v.index) } : {}),
          }}
        >
          {render(items[v.index]!, v.index)}
        </div>
      ))}
    </div>
  );
}
