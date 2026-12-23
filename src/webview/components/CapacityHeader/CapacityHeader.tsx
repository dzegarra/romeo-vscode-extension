import type { RefObject } from "react";
import { Badge } from "../Badge/Badge.tsx";
import { Button } from "../Button/Button.tsx";
import { Segments } from "../Button/Segments.tsx";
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
  /** "Settings…", and the prompt shown while capacity is Off. */
  onSettings?: () => void;
  /** The Capacity settings popover is open: the button is pressed. */
  settingsOpen?: boolean;
  /** Members capacity: the info button that opens the legend; shown when given. */
  onLegend?: () => void;
  /** The legend popover is open: the button is pressed. */
  legendOpen?: boolean;
  /** The zoom (058): px per day, the same − / + as the Release planner's; at a limit its button is disabled. */
  zoom?: { px: number; atMin: boolean; atMax: boolean; onZoom: (direction: "in" | "out") => void };
  /** The edit lock (capacity edits, assign and estimate write to Azure DevOps): shown when given. */
  lock?: { locked: boolean; minutesLeft?: number };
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
 * The header of the Capacity planner: the By team | By person | Members capacity switch, Changes, the lock, Refresh and
 * the Capacity settings button. Warnings and notes live in the footer (035/FR-017).
 */
export function CapacityHeader({
  grouping,
  off = false,
  summary,
  onGuide,
  loading = false,
  onRefresh,
  onGrouping,
  onSettings,
  settingsOpen = false,
  onLegend,
  legendOpen = false,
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
        {zoom && (
          <span className={s.zoom} role="group" aria-label="Zoom">
            <Button
              variant="icon"
              compact
              icon="zoom-out"
              label={zoom.atMin ? "Already the widest view" : "Zoom out (Ctrl + wheel)"}
              disabled={zoom.atMin}
              onClick={() => zoom.onZoom("out")}
            />
            <Button
              variant="icon"
              compact
              icon="zoom-in"
              label={zoom.atMax ? "Already the closest view" : "Zoom in (Ctrl + wheel)"}
              disabled={zoom.atMax}
              onClick={() => zoom.onZoom("in")}
            />
            <span className={s.percent} aria-live="polite" title="Pixels per week">
              {Math.round(zoom.px * 7)} px/week
            </span>
          </span>
        )}
        <span className={s.fill} />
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
        {lock && (
          <EditLockButton
            locked={lock.locked}
            {...(lock.minutesLeft === undefined ? {} : { minutesLeft: lock.minutesLeft })}
            {...(onLock ? { onLock } : {})}
          />
        )}
        {onRefresh && <RefreshButton busy={loading} onRefresh={onRefresh} />}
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
