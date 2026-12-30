import { Button } from "../Button/Button.tsx";
import { Glyph } from "../icons.tsx";
import { Spinner } from "../Spinner/Spinner.tsx";
import s from "./CreateSprintButton.module.css";
import { sprintActionText } from "./sprintActionText.ts";

export interface CreateSprintButtonProps {
  /** The projected sprint's name; empty when there is no number to raise. */
  label: string;
  onClick?: () => void;
}

/**
 * The button of a projected sprint while editing (040/FR-001): it covers its whole `BoardAxis` cell (`cellAction`)
 * and draws nothing itself. What shows it is the cell's `mark`.
 */
export function CreateSprintButton({ label, onClick }: CreateSprintButtonProps) {
  return (
    <span className={s.act}>
      <Button
        variant="raw"
        compact
        ariaLabel={sprintActionText(label)}
        onClick={() => onClick?.()}
      />
    </span>
  );
}

/** The "+" beside the sprint's name on hover and focus; a spinner while the dialog is being read. */
export function CreateSprintMark({ opening }: { opening?: boolean }) {
  return opening ? (
    <Spinner size={12} label="Opening" />
  ) : (
    <span className={s.plus} aria-hidden="true">
      <Glyph name="plus" size={12} />
    </span>
  );
}
