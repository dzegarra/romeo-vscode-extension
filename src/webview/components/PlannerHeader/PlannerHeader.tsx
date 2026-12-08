import { EditLockButton } from "../EditLockButton/EditLockButton.tsx";
import * as RadixPopover from "@radix-ui/react-popover";
import type { ReactNode } from "react";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { RefreshButton } from "../RefreshButton/RefreshButton.tsx";
import s from "./PlannerHeader.module.css";

export interface ReleaseChoice {
  /** The iteration path of the node: the key of the release (`Release` of `plannerProtocol`). */
  path: string;
  name: string;
}

/** The edit lock (plan "Lock"): `minutesLeft` is the time before it locks itself. */
export interface HeaderLock {
  locked: boolean;
  minutesLeft?: number;
}

export interface PlannerHeaderProps {
  /** The release shown: a node's name, or the dates of a range. */
  release: string;
  /** The path of the node shown (none for a date range). */
  releasePath?: string;
  /** The nodes that hold the planner teams' sprints (FR-002). */
  releases: readonly ReleaseChoice[];
  /** A load is running: Refresh turns. */
  loading?: boolean;
  /** The plan is the host's latest: "Up to date" is written next to Refresh. */
  upToDate?: boolean;
  /** The host could not read the plan: the message is written under the title. */
  error?: string;
  /** Left out: no Edit plan button. */
  lock?: HeaderLock;
  /** Groups in the change log: the Changes button shows once something was written. */
  changes?: number;
  logOpen?: boolean;
  /** The legend's button and panel (a slot: `PlannerLegend`). */
  legend?: ReactNode;
  /** The options' button and panel, always last (a slot: `PlannerOptions`). */
  options?: ReactNode;
  /**
   * The release button asks the host to choose (no menu here): the host's own pick lists the releases and
   * "Date range…". Left out: the button opens the menu of `releases`.
   */
  onChooseRelease?: () => void;
  onRelease?: (path: string) => void;
  /** "Date range…": the host asks for two dates (`chooseRelease`). */
  onDateRange?: () => void;
  onRefresh?: () => void;
  /** Unlock (false) or lock now (true). */
  onLock?: (locked: boolean) => void;
  onLog?: () => void;
  /** Opens the Capacity planner (035); the button shows when this is given. */
  onCapacityPlanner?: () => void;
}

/**
 * The head of the Release planner: "Release planner · <release> ▾" (the menu of the releases, then
 * "Date range…"), Capacity planner, Changes (once something was written), the lock ("Edit plan", or "Editing" with the
 * minutes left), the legend, Refresh and the options.
 */
export function PlannerHeader({
  release,
  releasePath,
  releases,
  loading,
  upToDate,
  error,
  lock,
  changes = 0,
  logOpen,
  legend,
  options,
  onChooseRelease,
  onRelease,
  onDateRange,
  onRefresh,
  onLock,
  onLog,
  onCapacityPlanner,
}: PlannerHeaderProps) {
  return (
    <header className={s.root} aria-busy={loading}>
      <div className={s.left}>
        <h1 className={s.title}>Release planner</h1>
        {onChooseRelease ? (
          <button
            type="button"
            className={s.release}
            title="Choose another release or a date range"
            onClick={onChooseRelease}
          >
            {release}
            <Glyph name="chevron-down" size={14} className={s.caret} />
          </button>
        ) : (
          <RadixPopover.Root>
            <RadixPopover.Trigger asChild>
              <button
                type="button"
                className={s.release}
                title="Release shown: the others are in the menu"
                aria-haspopup="listbox"
              >
                {release}
                <Glyph name="chevron-down" size={14} className={s.caret} />
              </button>
            </RadixPopover.Trigger>
            <RadixPopover.Content
              className={s.menu}
              role="listbox"
              aria-label="Releases"
              align="start"
              sideOffset={6}
              collisionPadding={8}
              onOpenAutoFocus={(e) => {
                e.preventDefault();
                (e.currentTarget as HTMLElement).querySelector<HTMLElement>("button")?.focus();
              }}
            >
              {releases.map((r) => (
                <RadixPopover.Close asChild key={r.path}>
                  <button
                    type="button"
                    role="option"
                    className={s.option}
                    aria-selected={r.path === releasePath}
                    onClick={() => onRelease?.(r.path)}
                  >
                    <span className={s.check}>
                      {r.path === releasePath && <Glyph name="check" size={12} />}
                    </span>
                    {r.name}
                  </button>
                </RadixPopover.Close>
              ))}
              {releases.length > 0 && <span className={s.rule} role="separator" />}
              <RadixPopover.Close asChild>
                <button type="button" role="option" className={s.option} onClick={onDateRange}>
                  <span className={s.check}>
                    {releasePath === undefined && <Glyph name="check" size={12} />}
                  </span>
                  Date range…
                </button>
              </RadixPopover.Close>
            </RadixPopover.Content>
          </RadixPopover.Root>
        )}
      </div>
      <div className={s.tools} role="toolbar" aria-label="Planner tools">
        {onCapacityPlanner && (
          <button
            type="button"
            className={s.tool}
            title="Show the Capacity planner"
            onClick={onCapacityPlanner}
          >
            <Glyph name="capacity-planner" size={14} />
            Capacity planner
          </button>
        )}
        {changes > 0 && (
          <button
            type="button"
            className={cx(s.tool, logOpen && s.toolOn)}
            aria-pressed={logOpen === true}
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
        {legend}
        {upToDate && !loading && !error && (
          <span className={s.status} role="status">
            Up to date
          </span>
        )}
        <RefreshButton busy={loading} onRefresh={onRefresh} />
        {options}
      </div>
      {error && (
        <p className={s.error} role="alert">
          <Glyph name="alert-triangle" size={14} />
          <span>{error}</span>
          <Button variant="secondary" onClick={onRefresh}>
            Retry
          </Button>
        </p>
      )}
    </header>
  );
}
