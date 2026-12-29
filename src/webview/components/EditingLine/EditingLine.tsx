import { Glyph } from "../icons.tsx";
import s from "./EditingLine.module.css";

export interface EditingLineProps {
  /** Whole minutes before the plan locks itself, rounded up. */
  minutes: number;
}

/** The footer's line while a planner is being edited (059/FR-004). */
export function EditingLine({ minutes }: EditingLineProps) {
  return (
    <span className={s.root}>
      <Glyph name="unlock" size={14} />
      <span>
        <strong>Editing:</strong> changes are saved to Azure DevOps · Locks in {minutes} min
      </span>
    </span>
  );
}
