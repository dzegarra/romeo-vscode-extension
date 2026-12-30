import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { Input } from "../ui/input/input.tsx";
import { Textarea } from "../ui/textarea/textarea.tsx";
import { NumberInput } from "../ui/number-input/number-input.tsx";
import { SearchInput } from "../ui/search-input/search-input.tsx";
import { cn } from "../../lib/cn.ts";
import { Field, fieldIds, useFieldId } from "../Field/Field.tsx";

interface Common {
  label: string;
  hint?: ReactNode;
  error?: ReactNode;
  disabled?: boolean;
  /** `xs` 24 px for toolbars; default is the kit's `sm` 32 px. */
  compact?: boolean;
  /** Hide the visible label (the name stays for assistive tech). */
  hideLabel?: boolean;
  id?: string;
  className?: string;
}

// Kit input text is 13/18 (`text-md`) at every size.
const TEXT = "text-md md:text-md";
const XS = "h-6 rounded-sm px-2";
// The number box is a group inside a root: the height and radius go on the group, the steppers shrink with it.
const XS_NUMBER =
  "[&_[data-slot=number-input-group]]:h-6 [&_[data-slot=number-input-group]]:rounded-sm [&_button]:w-6";

export interface TextFieldProps
  extends
    Common,
    Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "id" | "className" | "disabled"> {
  readOnly?: boolean;
  /** Keeps the field's box with a hidden label and no message, so a message that comes and goes does not remount the input. */
  keepField?: boolean;
}

/** Single-line text over baby-ui `input`: label, hint, error, disabled, read-only. */
export function TextField({
  label,
  hint,
  error,
  disabled,
  compact,
  hideLabel,
  id: idProp,
  className,
  keepField,
  ...rest
}: TextFieldProps) {
  const id = useFieldId(idProp);
  const ids = fieldIds(id, hint, error);
  const control = (
    <Input
      {...rest}
      id={id}
      size="sm"
      disabled={disabled}
      invalid={Boolean(error)}
      aria-describedby={ids["aria-describedby"]}
      aria-label={hideLabel ? label : undefined}
      className={cn(TEXT, compact && XS, rest.readOnly && "bg-foreground/[0.04]", className)}
    />
  );
  return hideLabel && !hint && !error && !keepField ? (
    control
  ) : (
    <Field label={hideLabel ? null : label} hint={hint} error={error} disabled={disabled} id={id}>
      {control}
    </Field>
  );
}

export interface SearchFieldProps extends Common {
  value?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  /** A key that focuses the field from anywhere. */
  shortcut?: string;
}

/** Search box over baby-ui `search-input`. The label is its accessible name and placeholder. */
export function SearchField({
  label,
  hint,
  error,
  disabled,
  compact,
  hideLabel = true,
  id: idProp,
  className,
  ...rest
}: SearchFieldProps) {
  const id = useFieldId(idProp);
  const ids = fieldIds(id, hint, error);
  const control = (
    <SearchInput
      {...rest}
      id={id}
      label={label}
      size="sm"
      disabled={disabled}
      aria-invalid={error ? true : undefined}
      aria-describedby={ids["aria-describedby"]}
      className={cn(TEXT, compact && XS, className)}
    />
  );
  return hideLabel && !hint && !error ? (
    control
  ) : (
    <Field label={hideLabel ? null : label} hint={hint} error={error} disabled={disabled} id={id}>
      {control}
    </Field>
  );
}

export interface NumberFieldProps extends Common {
  value: number | null;
  onValueChange: (value: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  prefix?: string;
  suffix?: string;
  placeholder?: string;
}

/** Number box with steppers over baby-ui `number-input`. */
export function NumberField({
  label,
  hint,
  error,
  disabled,
  compact,
  hideLabel,
  id: idProp,
  className,
  ...rest
}: NumberFieldProps) {
  const id = useFieldId(idProp);
  return (
    <Field label={hideLabel ? null : label} hint={hint} error={error} disabled={disabled} id={id}>
      <NumberInput
        {...rest}
        id={id}
        aria-label={hideLabel ? label : undefined}
        size="sm"
        disabled={disabled}
        invalid={Boolean(error)}
        className={cn(TEXT, compact && XS_NUMBER, className)}
      />
    </Field>
  );
}

export interface TextareaFieldProps
  extends
    Common,
    Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "size" | "id" | "className" | "disabled"> {}

/** Multi-line text over baby-ui `textarea`: label, hint, error, disabled, read-only. */
export function TextareaField({
  label,
  hint,
  error,
  disabled,
  compact,
  hideLabel,
  id: idProp,
  className,
  ...rest
}: TextareaFieldProps) {
  const id = useFieldId(idProp);
  const ids = fieldIds(id, hint, error);
  const control = (
    <Textarea
      {...rest}
      id={id}
      size="sm"
      rows={rest.rows ?? (compact ? 2 : 3)}
      disabled={disabled}
      invalid={Boolean(error)}
      aria-describedby={ids["aria-describedby"]}
      aria-label={hideLabel ? label : undefined}
      className={cn(TEXT, rest.readOnly && "bg-foreground/[0.04]", className)}
    />
  );
  return hideLabel && !hint && !error ? (
    control
  ) : (
    <Field label={hideLabel ? null : label} hint={hint} error={error} disabled={disabled} id={id}>
      {control}
    </Field>
  );
}
