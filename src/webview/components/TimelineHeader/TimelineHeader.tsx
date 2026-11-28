import type { ReactNode } from "react";
import { Button } from "../Button/Button.tsx";
import { DensityToggle, type Density } from "../DensityToggle/DensityToggle.tsx";
import s from "./TimelineHeader.module.css";

export interface TimelineHeaderProps {
  /** The iteration picker (it is the title of the page). */
  picker: ReactNode;
  density: Density;
  onDensity?: (value: Density) => void;
  onRefresh?: () => void;
  /** The model is loading: refresh and collapse all are disabled. */
  loading?: boolean;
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
        {onLegend && <Button
            variant="icon"
            icon="info"
            label="Legend"
            expanded={legendOpen ?? false}
            onClick={onLegend}
          />}
        {onCollapseAll && (
          <Button
            variant="icon"
            icon="collapse-all"
            label="Collapse all"
            disabled={loading}
            onClick={onCollapseAll}
          />
        )}
        <Button
          variant="icon"
          icon="refresh"
          label="Refresh"
          disabled={loading}
          onClick={onRefresh}
        />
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
