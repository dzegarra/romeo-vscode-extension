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

export type CapacityGrouping = "team" | "person" | "members";

export interface CapacityHeaderProps {
  grouping: CapacityGrouping;
  /** How capacity is counted, in words (with the process's own level name for estimates); none: Off. */
  modeLabel?: string;
  /** Unassigned items (By person: "at the bottom"). */
  unassigned?: number;
  /** How capacity is counted, one quiet line under the header (047/FR-009), with its Guide link; none: Off. */
  summary?: string;
  /** "Guide": opens People and capacity · How capacity is counted. */
  onGuide?: () => void;
  /** Items assigned to a person who takes no part in their team sprint (045/FR-019): "3 items assigned outside". */
  assignedOutside?: number;
  /** Its native tooltip: what it means and the ids of the items, one per line. */
  assignedOutsideTip?: string;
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
  /**
   * Capacity edits wait to be saved (045): "Unsaved capacity edits · Save…" in By team and By person, when capacity
   * is not Off; Save… opens the Members capacity view and its preview.
   */
  pendingApply?: { onApply: () => void };
  /**
   * The Members capacity view (045): `unplanned` people with days with no hours, `edited` when the screen holds edits
   * (Discard edits is drawn), Save changes sends them; `changes` counts them (0: Save changes is disabled). The view shows these instead of the board's own warnings.
   */
  members?: {
    unplanned: number;
    edited: boolean;
    changes: number;
    onApply: () => void;
    onDiscard: () => void;
  };
}

const SWITCH: readonly { value: CapacityGrouping; text: string }[] = [
  { value: "team", text: "By team" },
  { value: "person", text: "By person" },
  { value: "members", text: "Members capacity" },
];

/**
 * The header of the Capacity planner: its title, the By team | By person switch, the people filter, the warnings the
 * board cannot show on its own, the lock, Refresh, how capacity is counted and the Capacity settings button. Off: a prompt to choose how the project counts capacity.
 */
export function CapacityHeader({
  grouping,
  modeLabel,
  summary,
  onGuide,
  unassigned = 0,
  withoutSkill = 0,
  assignedOutside = 0,
  assignedOutsideTip,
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
  members,
  pendingApply,
}: CapacityHeaderProps) {
  const off = modeLabel === undefined;
  const shared = grouping === "members" && members !== undefined;
  return (
    <>
      <div className={cx(s.root, shared && s.wrap)} role="toolbar" aria-label="Capacity planner">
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
        {people && !shared && (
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
        {shared && members.unplanned > 0 && (
          <span
            className={s.warn}
            role="status"
            title={`${members.unplanned} ${members.unplanned === 1 ? "person" : "people"} with unplanned days`}
          >
            ⚠ {members.unplanned} {members.unplanned === 1 ? "person" : "people"} with unplanned
            days
          </span>
        )}
        {!shared && !off && grouping === "person" && unassigned > 0 && (
          <span className={s.warn} role="status">
            ⚠ {unassigned} unassigned · at the bottom
          </span>
        )}
        {!shared && !off && grouping === "team" && withoutSkill > 0 && (
          <span className={s.warn} role="status">
            ⚠ {withoutSkill} without skill
          </span>
        )}
        {!off && assignedOutside > 0 && (
          <span
            className={s.warn}
            role="status"
            title={
              assignedOutsideTip ??
              `${assignedOutside} ${assignedOutside === 1 ? "item" : "items"} assigned outside`
            }
          >
            ⚠ {assignedOutside} {assignedOutside === 1 ? "item" : "items"} assigned outside
          </span>
        )}
        {!shared && !off && unmatchedRules > 0 && (
          <span className={s.quiet}>
            {unmatchedRules} skill {unmatchedRules === 1 ? "rule matches" : "rules match"} nothing
          </span>
        )}
        {!shared && !off && noVelocity.length > 0 && (
          <span className={s.quiet} title={`No velocity yet: ${noVelocity.join(", ")}`}>
            No velocity yet
          </span>
        )}
        {!shared && !off && pendingApply && (
          <>
            <span className={s.warn} role="status" title="Unsaved capacity edits">
              Unsaved capacity edits ·
            </span>
            <Button variant="link" onClick={pendingApply.onApply}>
              Save…
            </Button>
          </>
        )}
        {lock && !shared && (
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
        {shared && (
          <span className={s.actions}>
            {members.edited && (
              <Button variant="ghost" onClick={members.onDiscard}>
                Discard edits
              </Button>
            )}
            {off && <span className={s.quiet}>Capacity is Off</span>}
            <Button variant="primary" disabled={members.changes === 0} onClick={members.onApply}>
              {members.changes > 0 ? `Save changes (${String(members.changes)})` : "Save changes"}
            </Button>
          </span>
        )}
        {shared ? null : off ? (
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
      {summary && !shared && !off && (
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
