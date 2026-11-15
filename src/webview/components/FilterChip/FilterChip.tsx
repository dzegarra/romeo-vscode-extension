import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import s from "./FilterChip.module.css";

export interface FilterChipProps {
  label: string;
  /** The value is hidden from the list: grey and dashed. */
  hidden: boolean;
  /** The process colour of a type, `#rrggbb`. */
  color?: string;
  focused?: boolean;
  onToggle?: () => void;
}

/** One value of a filter: shown or hidden. A toggle button that says which (FR-014). */
export function FilterChip({ label, hidden, color, focused, onToggle }: FilterChipProps) {
  return (
    <button
      type="button"
      className={cx(s.root, hidden && s.hidden, focused && s.focused)}
      aria-pressed={!hidden}
      aria-label={`${label}, ${hidden ? "hidden" : "shown"}`}
      onClick={onToggle}
    >
      {color ? (
        <span className={s.swatch} aria-hidden="true" style={{ ["--c" as string]: color }} />
      ) : null}
      <span className={s.label}>{label}</span>
      {hidden ? <Glyph name="eye-off" size={11} className={s.off} /> : null}
    </button>
  );
}
