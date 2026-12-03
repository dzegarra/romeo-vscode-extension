import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import s from "./SidebarView.module.css";

export interface SidebarViewProps {
  /** A Banner (optional), then the SprintTree or a ViewState. */
  children?: ReactNode;
}

/** The thumb's place along the page's scroll, or null while the content fits (no thumb). */
interface Thumb {
  top: number;
  height: number;
}

const MIN_THUMB = 24;

function measure(): Thumb | null {
  const el = document.scrollingElement;
  if (!el) return null;
  const view = el.clientHeight;
  const total = el.scrollHeight;
  if (total <= view + 1) return null;
  const height = Math.max(MIN_THUMB, (view * view) / total);
  const top = (el.scrollTop / (total - view)) * (view - height);
  return { top, height };
}

/** The page of a sidebar webview: background, type, padding and an overlay scrollbar (022 FR-016). */
export function SidebarView({ children }: SidebarViewProps) {
  const [thumb, setThumb] = useState<Thumb | null>(null);
  const [dragging, setDragging] = useState(false);
  const grab = useRef(0);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-overlay-scroll", "");
    const update = () => setThumb(measure());
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const observer = new ResizeObserver(update);
    observer.observe(root);
    observer.observe(document.body);
    return () => {
      root.removeAttribute("data-overlay-scroll");
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      observer.disconnect();
    };
  }, []);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!thumb) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    grab.current = e.clientY - thumb.top;
    setDragging(true);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const el = document.scrollingElement;
    if (!dragging || !el || !thumb) return;
    const room = el.clientHeight - thumb.height;
    const top = Math.min(Math.max(e.clientY - grab.current, 0), room);
    el.scrollTop = (top / room) * (el.scrollHeight - el.clientHeight);
  };

  return (
    <div className={s.root} data-panel="">
      {children}
      {thumb && (
        <div
          className={s.thumb}
          data-scroll-thumb=""
          data-dragging={dragging || undefined}
          aria-hidden="true"
          style={{ top: thumb.top, height: thumb.height }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
        />
      )}
    </div>
  );
}
