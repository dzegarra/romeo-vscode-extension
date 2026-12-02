import { Glyph } from "../icons.tsx";
import s from "./PeriodSelect.module.css";

export interface PeriodOption<P extends string = string> {
  value: P;
  /** The whole text shown, "Completed: 7 days". */
  label: string;
}

export interface PeriodSelectProps<P extends string = string> {
  /** The accessible name and tooltip, "Reviewed period". */
  title: string;
  options: readonly PeriodOption<P>[];
  value: P;
  onChange?: (value: P) => void;
  disabled?: boolean;
}

/** "Reviewed: hidden / active / 24 h / 7 days / 14 days" (020 FR-009), the reviews box's period. */
export const REVIEWED_PERIODS: readonly PeriodOption<
  "hidden" | "active" | "day" | "week" | "fortnight"
>[] = [
  { value: "hidden", label: "Reviewed: hidden" },
  { value: "active", label: "Reviewed: active" },
  { value: "day", label: "Reviewed: 24 h" },
  { value: "week", label: "Reviewed: 7 days" },
  { value: "fortnight", label: "Reviewed: 14 days" },
];

/** "Completed: hidden / 24 h / 7 days / 14 days" (020 FR-009), the mine box's period. */
export const COMPLETED_PERIODS: readonly PeriodOption<"hidden" | "day" | "week" | "fortnight">[] = [
  { value: "hidden", label: "Completed: hidden" },
  { value: "day", label: "Completed: 24 h" },
  { value: "week", label: "Completed: 7 days" },
  { value: "fortnight", label: "Completed: 14 days" },
];

/**
 * A period of a box's options row (020; ported from the old project's `PeriodSelect`): a native
 * select, so the keyboard, the screen reader and the list come with it, drawn as the board's
 * small bordered control with a chevron.
 */
export function PeriodSelect<P extends string>({
  title,
  options,
  value,
  onChange,
  disabled,
}: PeriodSelectProps<P>) {
  return (
    <span className={s.wrap}>
      <select
        className={s.select}
        title={title}
        aria-label={title}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          const next = options.find((o) => o.value === e.target.value)?.value;
          if (next !== undefined) onChange?.(next);
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Glyph name="chevron-down" size={12} className={s.chevron} />
    </span>
  );
}
