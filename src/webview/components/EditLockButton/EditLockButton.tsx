import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import s from "./EditLockButton.module.css";

export interface EditLockButtonProps {
  locked: boolean;
  /** Minutes before it locks itself, while editing. */
  minutesLeft?: number;
  onLock?: (locked: boolean) => void;
}

/** The edit lock of the planners: "Edit plan" while locked, the one filled amber button "Editing · locks in N min" while not. */
export function EditLockButton({ locked, minutesLeft, onLock }: EditLockButtonProps) {
  return (
    <button
      type="button"
      className={cx(s.tool, !locked && s.editing)}
      aria-pressed={!locked}
      title={
        locked
          ? "Locked: nothing can be moved by mistake. Click to edit the plan"
          : "Moves write to Azure DevOps. Click to lock now; it locks itself when idle and when the tab closes"
      }
      onClick={() => onLock?.(!locked)}
    >
      <Glyph name={locked ? "lock" : "unlock"} size={14} />
      {locked ? "Edit plan" : `Editing · locks in ${String(minutesLeft ?? 0)} min`}
    </button>
  );
}
