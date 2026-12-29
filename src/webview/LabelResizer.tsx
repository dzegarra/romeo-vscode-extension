import "./LabelResizer.css";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_LABEL_WIDTH,
  MIN_LABEL_WIDTH,
  clampLabelWidth,
  maxLabelWidth,
  widthAfterKey,
} from "../core/timeline/labelWidth";

// The resize handle of the pinned label column (014 T040): a focusable vertical separator on the
// right edge of the column. `width` is the applied width; `onResize` is live, `onCommit` fires at
// the end of a drag, on a double-click and 300 ms after the last key.

const SAVE_DELAY = 300;
const RESIZING = "tl-resizing";
/** The hit area's width, centred on the column's edge (`.tl-resize`). */
const HIT_WIDTH = 8;

interface Props {
  /** The whole pinned width (a section's column too): the handle sits at its right edge. */
  width: number;
  /** What a double-click and Enter reset to (default: the timeline's 300 px). */
  defaultWidth?: number;
  panelWidth: number;
  /** The narrowest the column may be (default: the timeline's 200 px). */
  minWidth?: number;
  onResize: (width: number) => void;
  onCommit: (width: number) => void;
}

export function LabelResizer({
  width,
  defaultWidth = DEFAULT_LABEL_WIDTH,
  panelWidth,
  minWidth = MIN_LABEL_WIDTH,
  onResize,
  onCommit,
}: Props) {
  const [active, setActive] = useState(false);
  const drag = useRef<{ x: number; start: number } | undefined>(undefined);
  const latest = useRef(width);
  latest.current = width;
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const stop = useCallback(() => {
    drag.current = undefined;
    setActive(false);
    document.body.classList.remove(RESIZING);
  }, []);
  useEffect(
    () => () => {
      clearTimeout(saveTimer.current);
      document.body.classList.remove(RESIZING);
    },
    [],
  );

  const change = (w: number, commitNow: boolean) => {
    onResize(w);
    clearTimeout(saveTimer.current);
    if (commitNow) onCommit(w);
    else saveTimer.current = setTimeout(() => onCommit(w), SAVE_DELAY);
  };

  return (
    <div
      className={`tl-resize${active ? " active" : ""}`}
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the label column"
      aria-valuenow={width}
      aria-valuemin={minWidth}
      aria-valuemax={maxLabelWidth(panelWidth, minWidth)}
      tabIndex={0}
      title="Drag to resize · double-click to reset"
      style={{ left: width - HIT_WIDTH / 2 }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.focus();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Not an active pointer (a synthetic event): the drag still follows the events it gets.
        }
        drag.current = { x: e.clientX, start: latest.current };
        setActive(true);
        document.body.classList.add(RESIZING);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d) onResize(clampLabelWidth(d.start + e.clientX - d.x, panelWidth, minWidth));
      }}
      onPointerUp={() => {
        if (!drag.current) return;
        stop();
        onCommit(latest.current);
      }}
      onPointerCancel={() => {
        const d = drag.current;
        if (!d) return;
        stop();
        onResize(d.start);
      }}
      onDoubleClick={() => change(clampLabelWidth(defaultWidth, panelWidth, minWidth), true)}
      onKeyDown={(e) => {
        const d = drag.current;
        if (e.key === "Escape" && d) {
          e.preventDefault();
          stop();
          onResize(d.start);
          return;
        }
        const next =
          e.key === "Enter"
            ? clampLabelWidth(defaultWidth, panelWidth, minWidth)
            : widthAfterKey(e.key, latest.current, panelWidth, minWidth);
        if (next === undefined) return;
        e.preventDefault();
        change(next, false);
      }}
    />
  );
}
