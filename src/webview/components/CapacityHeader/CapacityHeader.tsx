import type {
  PeoplePicker as PeoplePickerModel,
  PickerPerson,
} from "../../../core/timeline/types.ts";
import { Button } from "../Button/Button.tsx";
import { EditLockButton } from "../EditLockButton/EditLockButton.tsx";
import { PeoplePicker } from "../PeoplePicker/PeoplePicker.tsx";
import { RefreshButton } from "../RefreshButton/RefreshButton.tsx";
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
  /**
   * The people filter (the Whole team control): `count` is the people shown, a person is `chosen` when shown. Drawn when
   * given; ticks save at once through `onTogglePerson`, `onShowEveryone` shows everyone again.
   */
  people?: PeoplePickerModel;
  peopleOpen?: boolean;
  onPeopleOpen?: (open: boolean) => void;
  onTogglePerson?: (person: PickerPerson) => void;
  onShowEveryone?: () => void;
  /** A load is running (the plan or the capacity): Refresh turns. */
  loading?: boolean;
  /** Everything is the host's latest: "Up to date" is written next to Refresh. */
  upToDate?: boolean;
  /** Refresh is drawn when given. */
  onRefresh?: () => void;
  onGrouping?: (grouping: CapacityGrouping) => void;
  /** "Settings…", and the prompt shown while capacity is Off. */
  onSettings?: () => void;
  /** The Capacity settings dialog is open: the button is pressed. */
  settingsOpen?: boolean;
  /** The edit lock (assign and estimate write to Azure DevOps): shown when given. */
  lock?: { locked: boolean; minutesLeft?: number };
  onLock?: (locked: boolean) => void;
}

const SWITCH: readonly { value: CapacityGrouping; text: string }[] = [
  { value: "team", text: "By team" },
  { value: "person", text: "By person" },
];

/**
 * The header of the Capacity planner: its title, the By team | By person switch, the people filter, the warnings the
 * board cannot show on its own, the lock, Refresh, how capacity is counted and the Capacity settings button. Off: a prompt to choose how the project counts capacity.
 */
export function CapacityHeader({
  grouping,
  modeLabel,
  unassigned = 0,
  withoutSkill = 0,
  unmatchedRules = 0,
  noVelocity = [],
  people,
  peopleOpen = false,
  onPeopleOpen,
  onTogglePerson,
  onShowEveryone,
  loading = false,
  upToDate = false,
  onRefresh,
  onGrouping,
  onSettings,
  settingsOpen = false,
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
      {people && (
        <PeoplePicker
          picker={people}
          open={peopleOpen}
          onOpenChange={onPeopleOpen}
          onTogglePerson={onTogglePerson}
          onClear={onShowEveryone}
          clearLabel="Show everyone"
          clearDisabled={people.people.every((p) => p.chosen)}
          emptyText="Nobody to choose: no person has capacity or an item in this release."
        />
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
      {upToDate && !loading && (
        <span className={s.quiet} role="status">
          Up to date
        </span>
      )}
      {onRefresh && <RefreshButton busy={loading} onRefresh={onRefresh} />}
      {off ? (
        <button type="button" className={s.link} onClick={onSettings}>
          Choose how this project counts capacity…
        </button>
      ) : (
        <>
          <span className={s.mode}>{modeLabel}</span>
          <Button
            variant="icon"
            icon="sliders"
            label="Capacity settings"
            expanded={settingsOpen}
            onClick={onSettings}
          />
        </>
      )}
    </div>
  );
}
