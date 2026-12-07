import {
  DEFAULT_PX_PER_WEEK,
  ZOOM_STEPS,
  clampStep,
  isEagle,
} from "../../../core/planner/geometry.ts";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import s from "./PlannerToolbar.module.css";

export type PlannerDensity = "compact" | "comfortable";
export type EpicsMode = "folded" | "unfolded" | "mixed";

export interface PlannerToolbarProps {
  /** Every Epic is folded or unfolded; mixed: neither choice is on. */
  epics: EpicsMode;
  density: PlannerDensity;
  /** The process's name of the group level, plural; "Groups" when left out. */
  groupName?: string;
  /** The zoom, as an index of `ZOOM_STEPS` (pixels per week). */
  step: number;
  /** Today is scrolled out of view: "‹ Today" shows. */
  todayHidden?: boolean;
  /** The board is loading: the zoom and the moves are disabled. */
  loading?: boolean;
  onEpics?: (mode: "folded" | "unfolded") => void;
  onDensity?: (density: PlannerDensity) => void;
  onZoom?: (step: number) => void;
  onToday?: () => void;
  /** ← and →: one sprint of the first cadence back or forward. */
  onMove?: (direction: "back" | "forward") => void;
  /** Opens the Capacity planner beside this tab (035); the button shows when this is given. */
  onCapacityPlanner?: () => void;
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | "mixed";
  options: readonly { value: T; text: string }[];
  onChange?: (value: T) => void;
}) {
  return (
    <span className={s.labelled}>
      <span className={s.label}>{label}</span>
      <span className={s.group} role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            className={cx(s.choice, value === o.value && s.on)}
            onClick={() => onChange?.(o.value)}
          >
            {o.text}
          </button>
        ))}
      </span>
    </span>
  );
}

/**
 * The row under the release strip: the group level (Epics, Initiatives) Folded | Unfolded, Rows Compact | Comfortable, then the
 * zoom in steps of pixels per week, "‹ Today" (once today is out of view) and the arrows that move
 * by one sprint.
 */
export function PlannerToolbar({
  epics,
  groupName = "Groups",
  density,
  step,
  todayHidden,
  loading,
  onEpics,
  onDensity,
  onZoom,
  onToday,
  onMove,
  onCapacityPlanner,
}: PlannerToolbarProps) {
  const at = clampStep(step);
  const px = ZOOM_STEPS[at] ?? DEFAULT_PX_PER_WEEK;
  const eagle = isEagle(px);
  return (
    <div className={s.root} role="toolbar" aria-label="View">
      <Choice
        label={groupName}
        value={epics}
        options={[
          { value: "folded", text: "Folded" },
          { value: "unfolded", text: "Unfolded" },
        ]}
        onChange={onEpics}
      />
      <span className={s.sep} aria-hidden="true" />
      <Choice
        label="Rows"
        value={density}
        options={[
          { value: "compact", text: "Compact" },
          { value: "comfortable", text: "Comfortable" },
        ]}
        onChange={onDensity}
      />
      {onCapacityPlanner && (
        <Button
          variant="mini"
          label="Show the Capacity planner beside this tab"
          onClick={onCapacityPlanner}
        >
          Capacity planner
        </Button>
      )}
      <span className={s.nav} role="group" aria-label="Zoom and position">
        <Button
          variant="icon"
          icon="chevron-left"
          label="Back one sprint"
          disabled={loading}
          onClick={() => onMove?.("back")}
        />
        <Button
          variant="icon"
          icon="chevron-right"
          label="Forward one sprint"
          disabled={loading}
          onClick={() => onMove?.("forward")}
        />
        {todayHidden && (
          <Button variant="mini" label="Back to today (Home)" disabled={loading} onClick={onToday}>
            <Glyph name="chevron-left" size={12} />
            Today
          </Button>
        )}
        <span className={s.zoomSep} aria-hidden="true" />
        <Button
          variant="icon"
          icon="zoom-out"
          label={at === 0 ? "Already the widest view" : "Zoom out (Ctrl + wheel)"}
          disabled={loading || at === 0}
          onClick={() => onZoom?.(at - 1)}
        />
        <Button
          variant="icon"
          icon="zoom-in"
          label={
            at === ZOOM_STEPS.length - 1 ? "Already the closest view" : "Zoom in (Ctrl + wheel)"
          }
          disabled={loading || at === ZOOM_STEPS.length - 1}
          onClick={() => onZoom?.(at + 1)}
        />
        <span
          className={s.percent}
          aria-live="polite"
          title={eagle ? "Overview: cards show only their titles" : "Pixels per week"}
        >
          {px} px/week
        </span>
      </span>
    </div>
  );
}
