import { EditLockButton } from "../EditLockButton/EditLockButton.tsx";
import { cx } from "../cx.ts";
import s from "./CapacityHeader.module.css";

export type CapacityGrouping = "team" | "person";

export interface CapacityHeaderProps {
  grouping: CapacityGrouping;
  /** How capacity is counted, in words (with the process's own level name for estimates); none: Off. */
  modeLabel?: string;
  /** Unassigned items (By person: "at the bottom"). */
  unassigned?: number;
  /** Items no skill rule gave a skill (By team, estimates). */
  withoutSkill?: number;
  /** Skill rules that match no item: quiet, not a warning. */
  unmatchedRules?: number;
  /** Teams whose velocity has no value yet. */
  noVelocity?: readonly string[];
  /** "Everyone": also the people with no card; the toggle shows when `onEveryone` is given. */
  everyone?: boolean;
  onEveryone?: (value: boolean) => void;
  onGrouping?: (grouping: CapacityGrouping) => void;
  /** "Settings…", and the prompt shown while capacity is Off. */
  onSettings?: () => void;
  /** The edit lock (assign and estimate write to Azure DevOps): shown when given. */
  lock?: { locked: boolean; minutesLeft?: number };
  onLock?: (locked: boolean) => void;
}

const SWITCH: readonly { value: CapacityGrouping; text: string }[] = [
  { value: "team", text: "By team" },
  { value: "person", text: "By person" },
];

/**
 * The header of the Capacity planner: its title, the By team | By person switch, the warnings the board cannot show
 * on its own, how capacity is counted and "Settings…". Off: a prompt to choose how the project counts capacity.
 */
export function CapacityHeader({
  grouping,
  modeLabel,
  unassigned = 0,
  withoutSkill = 0,
  unmatchedRules = 0,
  noVelocity = [],
  everyone = false,
  onEveryone,
  onGrouping,
  onSettings,
  lock,
  onLock,
}: CapacityHeaderProps) {
  const off = modeLabel === undefined;
  return (
    <div className={s.root} role="toolbar" aria-label="Capacity planner">
      <span className={s.title}>Capacity planner</span>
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
      {onEveryone && (
        <button
          type="button"
          className={cx(s.choice, s.pill, everyone && s.on)}
          aria-pressed={everyone}
          title="Also show the people with no item in this release"
          onClick={() => onEveryone(!everyone)}
        >
          Everyone
        </button>
      )}
      <span className={s.fill} />
      {!off && grouping === "person" && unassigned > 0 && (
        <span className={s.warn} role="status">
          ⚠ {unassigned} unassigned · at the bottom
        </span>
      )}
      {!off && grouping === "team" && withoutSkill > 0 && (
        <span className={s.warn} role="status">
          ⚠ {withoutSkill} without skill
        </span>
      )}
      {!off && unmatchedRules > 0 && (
        <span className={s.quiet}>
          {unmatchedRules} skill {unmatchedRules === 1 ? "rule matches" : "rules match"} nothing
        </span>
      )}
      {!off && noVelocity.length > 0 && (
        <span className={s.quiet} title={`No velocity yet: ${noVelocity.join(", ")}`}>
          No velocity yet
        </span>
      )}
      {lock && (
        <EditLockButton
          locked={lock.locked}
          {...(lock.minutesLeft === undefined ? {} : { minutesLeft: lock.minutesLeft })}
          {...(onLock ? { onLock } : {})}
        />
      )}
      {off ? (
        <button type="button" className={s.link} onClick={onSettings}>
          Choose how this project counts capacity…
        </button>
      ) : (
        <>
          <span className={s.mode}>{modeLabel}</span>
          <button type="button" className={s.link} onClick={onSettings}>
            Settings…
          </button>
        </>
      )}
    </div>
  );
}
