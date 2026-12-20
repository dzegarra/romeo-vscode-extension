import { Select } from "../Select/Select.tsx";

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
 * A period of a box's options row (020): the catalogue `Select`, compact, with the title as its name.
 */
export function PeriodSelect<P extends string>({
  title,
  options,
  value,
  onChange,
  disabled,
}: PeriodSelectProps<P>) {
  return (
    <Select
      label={title}
      hideLabel
      compact
      options={options}
      value={value}
      disabled={disabled}
      onValueChange={(v) => {
        const next = options.find((o) => o.value === v)?.value;
        if (next !== undefined) onChange?.(next);
      }}
    />
  );
}
