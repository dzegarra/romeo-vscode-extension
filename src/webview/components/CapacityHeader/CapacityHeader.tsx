import { Button } from "../Button/Button.tsx";
import { EditLockButton } from "../EditLockButton/EditLockButton.tsx";
import { RefreshButton } from "../RefreshButton/RefreshButton.tsx";
import { cx } from "../cx.ts";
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
  /** Everything is the host's latest: "Up to date" is written next to Refresh. */
  upToDate?: boolean;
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
  /** The edit lock (capacity edits, assign and estimate write to Azure DevOps): shown when given. */
  lock?: { locked: boolean; minutesLeft?: number };
  onLock?: (locked: boolean) => void;
  /** Groups in the planner's change log (035/FR-014): the Changes button shows once there is one. */
  changes?: number;
  /** The Changes panel is open: the button is pressed. */
  logOpen?: boolean;
  onLog?: () => void;
}

const SWITCH: readonly { value: CapacityGrouping; text: string }[] = [
  { value: "team", text: "By team" },
  { value: "person", text: "By person" },
  { value: "members", text: "Members capacity" },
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
  upToDate = false,
  onRefresh,
  onGrouping,
  onSettings,
  settingsOpen = false,
  onLegend,
  legendOpen = false,
  lock,
  onLock,
  changes = 0,
  logOpen = false,
  onLog,
}: CapacityHeaderProps) {
  return (
    <>
      <div className={s.root} role="toolbar" aria-label="Capacity planner">
        <span className={s.group} role="radiogroup" aria-label="Group by">
          {SWITCH.map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={grouping === o.value}
              className={cx(s.choice, grouping === o.value && s.on)}
              onClick={() => onGrouping?.(o.value)}
            >
              {o.text}
            </button>
          ))}
        </span>
        <span className={s.fill} />
        {changes > 0 && (
          <button
            type="button"
            className={cx(s.tool, logOpen && s.toolOn)}
            aria-pressed={logOpen}
            title="What the planner wrote to Azure DevOps, with Undo"
            onClick={onLog}
          >
            Changes
            <span className={s.count}>{changes}</span>
          </button>
        )}
        {lock && (
          <EditLockButton
            locked={lock.locked}
            {...(lock.minutesLeft === undefined ? {} : { minutesLeft: lock.minutesLeft })}
            {...(onLock ? { onLock } : {})}
          />
        )}
        {upToDate && !loading && (
          <span className={s.quiet} role="status">
            Up to date
          </span>
        )}
        {onRefresh && <RefreshButton busy={loading} onRefresh={onRefresh} />}
        {onLegend && grouping === "members" && (
          <Button
            variant="icon"
            icon="info"
            label="Legend"
            expanded={legendOpen}
            onClick={onLegend}
          />
        )}
        {off ? (
          <button type="button" className={s.link} onClick={onSettings}>
            Choose how this project counts capacity…
          </button>
        ) : (
          <Button
            variant="icon"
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
            <button type="button" className={s.guide} onClick={onGuide}>
              Guide
            </button>
          )}
        </p>
      )}
    </>
  );
}
