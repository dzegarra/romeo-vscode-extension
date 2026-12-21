import type { ReactNode, RefObject } from "react";
import { Button } from "../Button/Button.tsx";
import { DensityToggle, type Density } from "../DensityToggle/DensityToggle.tsx";
import { RefreshButton } from "../RefreshButton/RefreshButton.tsx";
import s from "./TimelineHeader.module.css";

export interface TimelineHeaderProps {
  /** The iteration picker (it is the title of the page). */
  picker: ReactNode;
  /** The scope toggle (015, 022 FR-008), the first control of the right-hand group. */
  scope?: ReactNode;
  /** The People button and its picker (015), shown in Whole team only. */
  people?: ReactNode;
  density: Density;
  onDensity?: (value: Density) => void;
  onRefresh?: () => void;
  /** The model is loading (Refresh is busy unless `refreshing` says otherwise). */
  loading?: boolean;
  /** A load is running (first load, Refresh, a project change): Refresh shows busy. Defaults to `loading`. */
  refreshing?: boolean;
  /** The zoom buttons (US4), drawn between the density toggle and the other tools. */
  zoom?: ReactNode;
  /** The legend is open (the button is drawn pressed). */
  legendOpen?: boolean;
  optionsOpen?: boolean;
  onLegend?: () => void;
  onOptions?: () => void;
  /** The buttons the legend and the options panels hang from. */
  legendRef?: RefObject<HTMLButtonElement | null>;
  optionsRef?: RefObject<HTMLButtonElement | null>;
}

/** The head of the sprint timeline: picker on the left, tools on the right. */
export function TimelineHeader({
  picker,
  scope,
  people,
  density,
  onDensity,
  onRefresh,
  loading,
  refreshing,
  zoom,
  legendOpen,
  optionsOpen,
  onLegend,
  onOptions,
  legendRef,
  optionsRef,
}: TimelineHeaderProps) {
  return (
    <header className={s.root}>
      <div className={s.left}>
        {picker}
        {people}
      </div>
      <div className={s.tools} role="toolbar" aria-label="Timeline tools" aria-busy={loading}>
        {scope}
        <DensityToggle value={density} onChange={onDensity} />
        {zoom && <span className={s.zoom}>{zoom}</span>}
        {onLegend && (
          <Button
            {...(legendRef ? { ref: legendRef } : {})}
            variant="icon"
            compact
            icon="info"
            label="Legend"
            expanded={legendOpen ?? false}
            onClick={onLegend}
          />
        )}
        <RefreshButton busy={refreshing ?? loading} onRefresh={onRefresh} />
        {onOptions && (
          <Button
            {...(optionsRef ? { ref: optionsRef } : {})}
            variant="icon"
            compact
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
