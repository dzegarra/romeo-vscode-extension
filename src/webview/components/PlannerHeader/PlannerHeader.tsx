import { EditLockButton } from "../EditLockButton/EditLockButton.tsx";
import type { ReactNode, RefObject } from "react";
import { Badge } from "../Badge/Badge.tsx";
import { Button } from "../Button/Button.tsx";
import { cn } from "../../lib/cn.ts";
import { DensityToggle, type Density } from "../DensityToggle/DensityToggle.tsx";
import { Glyph } from "../icons.tsx";
import { Menu, MenuCheckItem, MenuSeparator } from "../Menu/Menu.tsx";
import { RefreshButton } from "../RefreshButton/RefreshButton.tsx";
import s from "./PlannerHeader.module.css";

export interface ReleaseChoice {
  /** The iteration path of the node: the key of the release (`Release` of `plannerProtocol`). */
  path: string;
  name: string;
}

/** The Suggestions button (043 FR-011). */
export interface HeaderSuggestions {
  /** What was found so far; none written at 0. */
  count: number;
  /** The panel is open. */
  open?: boolean;
  /** There is no plan yet. */
  disabled?: boolean;
}

/** The edit lock (plan "Lock"). */
export interface HeaderLock {
  locked: boolean;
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
  /** Left out: no Suggestions button. */
  suggestions?: HeaderSuggestions;
  /** Groups in the change log: the Changes button shows once something was written. */
  changes?: number;
  logOpen?: boolean;
  /** The Changes button: the popover hangs from it. */
  logRef?: RefObject<HTMLButtonElement | null>;
  /** Compact rows: the toggle shows when this is given. */
  density?: Density;
  onDensity?: (value: Density) => void;
  /** The zoom (`BoardZoom`), after the density toggle. */
  zoom?: ReactNode;
  /** The "N dates to sync" button (`SyncDates`), just before the lock. */
  dates?: ReactNode;
  /**
   * The filter bar (`FilterBar`), between the planner tools and the dates (042, 062). With it, Capacity
   * planner, Suggestions and Changes are icon buttons in two rows, and one row starts at 1650 px of header.
   */
  search?: ReactNode;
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
  /** Opens or closes the Suggestions panel. */
  onSuggestions?: () => void;
}

/**
 * The head of the Release planner, in the DOM and on screen: the title and release menu; "Up to date" and the
 * view tools; Capacity planner, Suggestions, Changes and the filter bar; the dates button and the lock. Two rows, or one in a panel wide
 * enough for everything (059 FR-006).
 */
export function PlannerHeader({
  release,
  releasePath,
  releases,
  loading,
  upToDate,
  error,
  lock,
  suggestions,
  changes = 0,
  logOpen,
  logRef,
  density,
  onDensity,
  zoom,
  dates,
  search,
  legend,
  options,
  onChooseRelease,
  onRelease,
  onDateRange,
  onRefresh,
  onLock,
  onLog,
  onCapacityPlanner,
  onSuggestions,
}: PlannerHeaderProps) {
  // Shortened with an ellipsis when it does not fit: the tooltip has all of it.
  const name = (
    <span className={s.name} title={release}>
      {release}
    </span>
  );
  const searching = Boolean(search);
  return (
    <header className={s.root} aria-busy={loading}>
      <div className={cn(s.bar, searching && s.searching)}>
        <div className={s.row}>
          <div className={s.left}>
            <h1 className={s.title}>Release planner</h1>
            <span className={s.release}>
              {onChooseRelease ? (
                <Button
                  variant="ghost"
                  title="Choose another release or a date range"
                  onClick={onChooseRelease}
                >
                  {name}
                  <Glyph name="chevron-down" size={14} className={s.caret} />
                </Button>
              ) : (
                <Menu
                  label="Releases"
                  trigger={
                    <Button
                      variant="ghost"
                      title="Release shown: the others are in the menu"
                      haspopup="menu"
                    >
                      {name}
                      <Glyph name="chevron-down" size={14} className={s.caret} />
                    </Button>
                  }
                >
                  {releases.map((r) => (
                    <MenuCheckItem
                      key={r.path}
                      checked={r.path === releasePath}
                      onSelect={() => onRelease?.(r.path)}
                    >
                      {r.name}
                    </MenuCheckItem>
                  ))}
                  {releases.length > 0 && <MenuSeparator />}
                  <MenuCheckItem checked={releasePath === undefined} onSelect={onDateRange}>
                    Date range…
                  </MenuCheckItem>
                </Menu>
              )}
            </span>
          </div>
          <div className={s.view} role="toolbar" aria-label="View tools">
            {/* Keeps its room when empty, so nothing beside it moves. */}
            <span className={s.status} role="status">
              {upToDate && !loading && !error ? "Up to date" : ""}
            </span>
            {density && <DensityToggle value={density} onChange={onDensity} label="Compact rows" />}
            {zoom}
            {legend}
            <RefreshButton busy={loading} onRefresh={onRefresh} />
            {options}
          </div>
        </div>
        <div className={cn(s.row, s.second)}>
          <div className={s.group} role="toolbar" aria-label="Planner tools">
            {onCapacityPlanner && (
              <Button
                variant="secondary"
                compact
                icon="capacity-planner"
                title="Show the Capacity planner"
                data-tool="capacity"
                onClick={onCapacityPlanner}
              >
                {searching ? (
                  <span className={s.toolText}>Capacity planner</span>
                ) : (
                  "Capacity planner"
                )}
              </Button>
            )}
            {suggestions && (
              <Button
                variant="secondary"
                compact
                expanded={suggestions.open === true}
                disabled={suggestions.disabled === true}
                title="Suggestions: fixes for what is late, over capacity or does not match"
                data-tool={suggestions.count > 0 ? "suggestions" : "suggestions-none"}
                onClick={onSuggestions}
              >
                {searching ? (
                  <>
                    <Glyph name="lightbulb" size={12} className={s.toolIcon} />
                    <span className={s.toolText}>Suggestions</span>
                  </>
                ) : (
                  "Suggestions"
                )}
                {suggestions.count > 0 && (
                  <Badge tone="count" size="sm">
                    {suggestions.count}
                  </Badge>
                )}
              </Button>
            )}
            {changes > 0 && (
              <Button
                variant="secondary"
                compact
                {...(logRef ? { ref: logRef } : {})}
                expanded={logOpen === true}
                title={
                  searching
                    ? "Changes: what the planner wrote to Azure DevOps, with Undo"
                    : "What the planner wrote to Azure DevOps, with Undo"
                }
                onClick={onLog}
              >
                {searching ? (
                  <>
                    <Glyph name="history" size={12} className={s.toolIcon} />
                    <span className={s.toolText}>Changes</span>
                  </>
                ) : (
                  "Changes"
                )}
                <Badge tone="count" size="sm">
                  {changes}
                </Badge>
              </Button>
            )}
          </div>
          {search && <div className={s.search}>{search}</div>}
          <div className={s.end}>
            {dates}
            {lock && <EditLockButton locked={lock.locked} {...(onLock ? { onLock } : {})} />}
          </div>
        </div>
      </div>
      {error && (
        <p className={s.error} role="alert">
          <Glyph name="alert-triangle" size={14} />
          <span>{error}</span>
          <Button variant="secondary" compact onClick={onRefresh}>
            Retry
          </Button>
        </p>
      )}
    </header>
  );
}
