import { forwardRef } from "react";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import s from "./PeopleButton.module.css";

export interface PeopleButtonProps {
  /** The people shown (hand-picked and by team), once each. Always drawn, 0 too. */
  count: number;
  /** The picker is open (`aria-expanded`, drawn pressed). */
  open?: boolean;
  disabled?: boolean;
  /** The id of the picker it opens. */
  controls?: string;
  onClick?: () => void;
}

/** The button "People N ▾" that opens the people picker (015 US1); the old PeopleButton on our tokens. */
export const PeopleButton = forwardRef<HTMLButtonElement, PeopleButtonProps>(function PeopleButton(
  { count, open = false, disabled, controls, onClick },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      className={cx(s.root, open && s.on)}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={open ? controls : undefined}
      aria-label={count > 0 ? `People, ${String(count)} chosen` : "People, nobody chosen"}
      title="Choose the people and teams to show"
      disabled={disabled}
      onClick={onClick}
    >
      <span>People</span>
      <span className={s.count}>{count}</span>
      <Glyph name="chevron-down" size={14} />
    </button>
  );
});
