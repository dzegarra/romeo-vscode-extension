import type { ReactNode } from "react";
import {
  Select as KitSelect,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select/select.tsx";
import type { FieldSize } from "../ui/field/field.tsx";
import { Field, fieldIds, useFieldId } from "../Field/Field.tsx";
import { cn } from "../../lib/cn.ts";

export interface SelectOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

export interface SelectProps {
  label: string;
  options: readonly SelectOption[];
  value?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  hint?: ReactNode;
  error?: ReactNode;
  disabled?: boolean;
  /** `xs` 24 px for toolbars; default is the kit's `sm` 32 px. */
  compact?: boolean;
  hideLabel?: boolean;
  /** Starts with the menu open (stories). */
  defaultOpen?: boolean;
  id?: string;
  className?: string;
  /** `sm`: the field in the compact density of popovers. */
  size?: FieldSize;
}

/** A labelled drop-down over baby-ui `select`. */
export function Select({
  label,
  options,
  value,
  onValueChange,
  placeholder,
  hint,
  error,
  disabled,
  compact,
  hideLabel,
  defaultOpen,
  id: idProp,
  className,
  size: fieldSize,
}: SelectProps) {
  const id = useFieldId(idProp);
  const ids = fieldIds(id, hint, error);
  const size = compact ? "xs" : "sm";
  const control = (
    <KitSelect
      size={size}
      value={value}
      onValueChange={onValueChange}
      items={options}
      disabled={disabled}
      defaultOpen={defaultOpen}
    >
      <SelectTrigger
        id={id}
        aria-label={hideLabel ? label : undefined}
        aria-invalid={ids["aria-invalid"]}
        aria-describedby={ids["aria-describedby"]}
        className={cn("text-md", className)}
      >
        <SelectValue placeholder={placeholder} className="min-w-0 truncate text-start" />
      </SelectTrigger>
      <SelectContent className="outline-none">
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </KitSelect>
  );
  return hideLabel && !hint && !error ? (
    control
  ) : (
    <Field
      label={hideLabel ? null : label}
      hint={hint}
      error={error}
      disabled={disabled}
      id={id}
      {...(fieldSize ? { size: fieldSize } : {})}
    >
      {control}
    </Field>
  );
}
