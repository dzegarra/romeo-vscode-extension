import type { KeyboardEvent } from "react";
import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import s from "./TimelineCorner.module.css";

export interface TimelineCornerProps {
  /** Fold one level has a row or a section to close. */
  canFold: boolean;
  /** Unfold one level has a row or a section to open. */
  canUnfold: boolean;
  /** Today is one of the days drawn. */
  canToday: boolean;
  /** The model is loading: all three are disabled. */
  loading?: boolean;
  onFold?: () => void;
  onUnfold?: () => void;
  onToday?: () => void;
}

/**
 * The controls at the foot of the corner cell of the timeline (014): fold or unfold the rows one
 * level, and scroll to today. Fill the date-row slot of the axis (`BoardAxis` `dateSlot`).
 */
export function TimelineCorner({
  canFold,
  canUnfold,
  canToday,
  loading,
  onFold,
  onUnfold,
  onToday,
}: TimelineCornerProps) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];
    if (!keys.includes(e.key)) return;
    const buttons = [
      ...e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"),
    ];
    if (!buttons.length) return;
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const last = buttons.length - 1;
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? last
          : e.key === "ArrowLeft" || e.key === "ArrowUp"
            ? at <= 0
              ? last
              : at - 1
            : at >= last
              ? 0
              : at + 1;
    buttons[next]?.focus();
    e.preventDefault();
  };
  const todayName = canToday ? "Scroll to today" : "Today is outside these iterations";
  return (
    <div className={s.root} role="toolbar" aria-label="Rows and today" onKeyDown={onKeyDown}>
      <Button
        variant="icon"
        compact
        icon="fold-level"
        label="Fold one level"
        disabled={loading || !canFold}
        onClick={onFold}
      />
      <Button
        variant="icon"
        compact
        icon="unfold-level"
        label="Unfold one level"
        disabled={loading || !canUnfold}
        onClick={onUnfold}
      />
      <span className={s.right}>
        <Button
          variant="secondary"
          compact
          label={todayName}
          disabled={loading || !canToday}
          onClick={onToday}
        >
          <span className={s.cal}>
            <Glyph name="calendar-1" size={14} />
          </span>
          Today
        </Button>
      </span>
    </div>
  );
}
