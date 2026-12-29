import { Button } from "../Button/Button.tsx";
import s from "./BoardZoom.module.css";

export interface BoardZoomProps {
  /** The zoom in percent of the board's default width of a day; a fraction is rounded for the label. */
  percent: number;
  /** The board cannot go wider, or closer: − or + is disabled. */
  atMin: boolean;
  atMax: boolean;
  /** How the wheel key is named in the tooltips: "Ctrl", "Cmd" or "Shift". */
  keyName?: string;
  /** The board is loading: all three are disabled. */
  loading?: boolean | undefined;
  onZoomOut?: () => void;
  onZoomIn?: () => void;
  onReset?: () => void;
}

/** The zoom of a board, in its header: − and + (disabled at their limits), reset, and the zoom drawn. */
export function BoardZoom({
  percent,
  atMin,
  atMax,
  keyName = "Ctrl",
  loading,
  onZoomOut,
  onZoomIn,
  onReset,
}: BoardZoomProps) {
  const shown = Math.round(percent);
  return (
    <span className={s.root} role="group" aria-label="Zoom">
      <Button
        variant="icon"
        compact
        icon="zoom-out"
        label={`Zoom out (${keyName} + wheel)`}
        disabled={loading || atMin}
        onClick={onZoomOut}
      />
      <Button
        variant="icon"
        compact
        icon="zoom-in"
        label={`Zoom in (${keyName} + wheel)`}
        disabled={loading || atMax}
        onClick={onZoomIn}
      />
      <Button
        variant="icon"
        compact
        icon="zoom-reset"
        label="Reset zoom (100 %)"
        disabled={loading || shown === 100}
        onClick={onReset}
      />
      <span className={s.percent} aria-live="polite" title="Zoom">
        {shown} %
      </span>
    </span>
  );
}
