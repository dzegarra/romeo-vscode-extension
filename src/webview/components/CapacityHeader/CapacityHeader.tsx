import type { ReactNode, RefObject } from "react";
import { Badge } from "../Badge/Badge.tsx";
import { Button } from "../Button/Button.tsx";
import { Segments } from "../Button/Segments.tsx";
import { DensityToggle, type Density } from "../DensityToggle/DensityToggle.tsx";
import { EditLockButton } from "../EditLockButton/EditLockButton.tsx";
import { RefreshButton } from "../RefreshButton/RefreshButton.tsx";
import type { GlyphName } from "../icons.tsx";
import s from "./CapacityHeader.module.css";

export type CapacityGrouping = "team" | "person" | "members";

export interface CapacityHeaderProps {
  grouping: CapacityGrouping;
  /** Capacity is Off: the header offers "Choose how this project counts capacity…" and no settings button. */
  off?: boolean;
  /** How capacity is counted, one quiet line under the header (047/FR-009), with its Guide link; none: Off. */
  summary?: string;
  /** "Guide": opens People and capacity · How capacity is counted. */
  onGuide?: () => void;
  /** A load is running (the plan or the capacity): Refresh turns. */
  loading?: boolean;
  /** Refresh is drawn when given. */
  onRefresh?: () => void;
  onGrouping?: (grouping: CapacityGrouping) => void;
  /**
   * The search (`FindBox` and `BoardFilter`, 042/FR-017), right of the view switch; not drawn in Members capacity,
   * which has no cards.
   */
  search?: ReactNode;
  /** "Settings…", and the prompt shown while capacity is Off. */
  onSettings?: () => void;
  /** The Capacity settings popover is open: the button is pressed. */
  settingsOpen?: boolean;
  /** Members capacity: the info button that opens the legend; shown when given. */
  onLegend?: () => void;
  /** The legend popover is open: the button is pressed. */
  legendOpen?: boolean;
  /** The rows' density; with it, the Compact rows toggle shows. */
  density?: Density;
  onDensity?: (value: Density) => void;
  /** The zoom (`BoardZoom`), drawn after the density toggle. */
  zoom?: ReactNode;
  /** The edit lock (capacity edits, assign and estimate write to Azure DevOps): shown when given. */
  lock?: { locked: boolean };
  onLock?: (locked: boolean) => void;
  /** Groups in the planner's change log (035/FR-014): the Changes button shows once there is one. */
  changes?: number;
  /** The Changes popover is open: the button is expanded. */
  logOpen?: boolean;
  onLog?: () => void;
  /** The buttons the Changes, legend and settings panels hang from (the settings has two forms: the link and the icon). */
  logRef?: RefObject<HTMLButtonElement | null>;
  legendRef?: RefObject<HTMLButtonElement | null>;
  settingsRef?: RefObject<HTMLButtonElement | null>;
}

const SWITCH: readonly { value: CapacityGrouping; text: string; icon: GlyphName }[] = [
  { value: "team", text: "By team", icon: "users" },
  { value: "person", text: "By person", icon: "user" },
  { value: "members", text: "Members capacity", icon: "effort" },
];

/**
 * The header of the Capacity planner: the By team | By person | Members capacity switch, Changes, the lock, the density
 * and zoom of the board, Refresh and the Capacity settings button. Warnings and notes live in the footer (035/FR-017).
 */
export function CapacityHeader({
  grouping,
  off = false,
  summary,
  onGuide,
  loading = false,
  onRefresh,
  onGrouping,
  search,
  onSettings,
  settingsOpen = false,
  onLegend,
  legendOpen = false,
  density,
  onDensity,
  zoom,
  lock,
  onLock,
  changes = 0,
  logOpen = false,
  onLog,
  legendRef,
  logRef,
  settingsRef,
}: CapacityHeaderProps) {
  return (
    <>
      <div className={s.root} role="toolbar" aria-label="Capacity planner">
        <Segments
          label="Group by"
          compact
          value={grouping}
          options={SWITCH.map((o) => ({ value: o.value, label: o.text, icon: o.icon }))}
          onChange={(v) => onGrouping?.(v)}
        />
        {search && grouping !== "members" && <div className={s.search}>{search}</div>}
        {/* One group: in a narrow panel it goes to a second line whole, at the right. */}
        <div className={s.tools}>
          {changes > 0 && (
            <Button
              variant="secondary"
              compact
              {...(logRef ? { ref: logRef } : {})}
              expanded={logOpen}
              title="What the planner wrote to Azure DevOps, with Undo"
              onClick={onLog}
            >
              Changes
              <Badge tone="count" size="sm">
                {changes}
              </Badge>
            </Button>
          )}
          {lock && <EditLockButton locked={lock.locked} {...(onLock ? { onLock } : {})} />}
          {density && <DensityToggle label="Compact rows" value={density} onChange={onDensity} />}
          {zoom}
          {onLegend && grouping === "members" && (
            <Button
              {...(legendRef ? { ref: legendRef } : {})}
              variant="icon"
              compact
              icon="info"
              label="Legend"
              expanded={legendOpen}
              onClick={onLegend}
            />
          )}
          {onRefresh && <RefreshButton busy={loading} onRefresh={onRefresh} />}
          {off ? (
            <Button
              {...(settingsRef ? { ref: settingsRef } : {})}
              variant="link"
              compact
              onClick={onSettings}
            >
              Choose how this project counts capacity…
            </Button>
          ) : (
            <Button
              {...(settingsRef ? { ref: settingsRef } : {})}
              variant="icon"
              compact
              icon="sliders"
              label="View options"
              expanded={settingsOpen}
              onClick={onSettings}
            />
          )}
        </div>
      </div>
      {summary && !off && grouping !== "members" && (
        <p className={s.summary} title={summary}>
          <span className={s.text}>
            <span className={s.lead}>How capacity is counted:</span> {summary}
          </span>
          {onGuide && (
            <Button variant="link" compact onClick={onGuide}>
              Guide
            </Button>
          )}
        </p>
      )}
    </>
  );
}
