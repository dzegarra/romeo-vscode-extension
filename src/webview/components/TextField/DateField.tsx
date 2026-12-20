import type { ReactNode } from "react";
import { DatePicker } from "../ui/date-picker/date-picker.tsx";
import { cn } from "../../lib/cn.ts";
import { Field, fieldIds, useFieldId } from "../Field/Field.tsx";

export interface DateFieldProps {
  label: string;
  value: Date | null;
  onValueChange: (value: Date | null) => void;
  hint?: ReactNode;
  error?: ReactNode;
  disabled?: boolean;
  /** 24 px for toolbars; default is the kit's `sm` 32 px. */
  compact?: boolean;
  hideLabel?: boolean;
  min?: Date;
  max?: Date;
  locale?: string;
  id?: string;
  className?: string;
}

/** A segmented date with a calendar popover over baby-ui `date-picker`: label, hint, error, disabled. */
export function DateField({
  label,
  hint,
  error,
  disabled,
  compact,
  hideLabel,
  id: idProp,
  className,
  ...rest
}: DateFieldProps) {
  const id = useFieldId(idProp);
  const ids = fieldIds(id, hint, error);
  return (
    <Field label={hideLabel ? null : label} hint={hint} error={error} disabled={disabled} id={id}>
      <DatePicker
        {...rest}
        id={id}
        size="sm"
        disabled={disabled}
        invalid={Boolean(error)}
        aria-label={label}
        aria-describedby={ids["aria-describedby"]}
        className={cn(
          "[&_[data-slot=date-picker-group]]:gap-2 [&_[data-slot=date-picker-group]]:text-md",
          compact &&
            "[&_[data-slot=date-picker-group]]:h-6 [&_[data-slot=date-picker-group]]:rounded-sm",
          className,
        )}
      />
    </Field>
  );
}
