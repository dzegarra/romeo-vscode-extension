import type { ReactNode } from "react";
import { Button } from "../Button/Button.tsx";
import { DensityToggle, type Density } from "../DensityToggle/DensityToggle.tsx";
import { RefreshButton } from "../RefreshButton/RefreshButton.tsx";
import s from "./TimelineHeader.module.css";

export interface TimelineHeaderProps {
  /** The iteration picker (it is the title of the page). */
  picker: ReactNode;
  density: Density;
  onDensity?: (value: Density) => void;
  onRefresh?: () => void;
  /** The model is loading: collapse all is disabled (and Refresh is busy unless `refreshing` says otherwise). */
  loading?: boolean;
  /** A load is running (first load, Refresh, a project change): Refresh shows busy and collapse all is disabled. Defaults to `loading`. */
  refreshing?: boolean;
  /** The zoom buttons (US4), drawn between the density toggle and the other tools. */
  zoom?: ReactNode;
  /** The legend is open (the button is drawn pressed). */
  legendOpen?: boolean;
  optionsOpen?: boolean;
  onLegend?: () => void;
  onCollapseAll?: () => void;
  onOptions?: () => void;
}

/** The head of the sprint timeline: picker on the left, tools on the right. */
export function TimelineHeader({
  picker,
  density,
  onDensity,
  onRefresh,
  loading,
  refreshing,
  zoom,
  legendOpen,
  optionsOpen,
  onLegend,
  onCollapseAll,
  onOptions,
}: TimelineHeaderProps) {
  return (
    <header className={s.root}>
      {picker}
      <div className={s.tools} role="toolbar" aria-label="Timeline tools" aria-busy={loading}>
        <DensityToggle value={density} onChange={onDensity} />
        {zoom && <span className={s.zoom}>{zoom}</span>}
        {onLegend && (
          <Button
            variant="icon"
            icon="info"
            label="Legend"
            expanded={legendOpen ?? false}
            onClick={onLegend}
          />
        )}
        {onCollapseAll && (
          <Button
            variant="icon"
            icon="collapse-all"
            label="Collapse all"
            disabled={refreshing ?? loading}
            onClick={onCollapseAll}
          />
        )}
        <RefreshButton busy={refreshing ?? loading} onRefresh={onRefresh} />
        {onOptions && (
          <Button
            variant="icon"
            icon="sliders"
            label="View options"
            expanded={optionsOpen ?? false}
            onClick={onOptions}
          />
        )}
      </div>
    </header>
  );
}
