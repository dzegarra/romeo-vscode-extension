import { MAX_ZOOM, canZoomOut, effectiveZoom } from "../../../core/timeline/zoom.ts";
import { Button } from "../Button/Button.tsx";
import s from "./TimelineHeader.module.css";

export interface TimelineZoomProps {
  /** The zoom setting, in percent (50 to 1000). */
  zoom: number;
  /** The zoom at which the whole axis fits the lanes. */
  fit: number;
  /** How the wheel key is named in the tooltips: "Ctrl", "Cmd" or "Shift". */
  keyName?: string;
  onZoomOut?: () => void;
  onZoomIn?: () => void;
  onReset?: () => void;
}

/** The zoom buttons of the timeline header: − and + (disabled at their limits), reset, and the zoom drawn. */
export function TimelineZoom({
  zoom,
  fit,
  keyName = "Ctrl",
  onZoomOut,
  onZoomIn,
  onReset,
}: TimelineZoomProps) {
  const shown = effectiveZoom(zoom, fit);
  return (
    <span className={s.zoomGroup} role="group" aria-label="Zoom of the timeline">
      <Button
        variant="icon"
        compact
        icon="zoom-out"
        label={`Zoom out (${keyName} + wheel)`}
        disabled={!canZoomOut(zoom, fit)}
        onClick={onZoomOut}
      />
      <Button
        variant="icon"
        compact
        icon="zoom-in"
        label={`Zoom in (${keyName} + wheel)`}
        disabled={shown >= MAX_ZOOM}
        onClick={onZoomIn}
      />
      <Button
        variant="icon"
        compact
        icon="zoom-reset"
        label="Reset zoom (100 %)"
        disabled={shown === 100}
        onClick={onReset}
      />
      <span className={s.percent} aria-live="polite" title="Zoom">
        {shown} %
      </span>
    </span>
  );
}
