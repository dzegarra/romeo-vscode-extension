import { useId, type ReactNode } from "react";
import {
  Field as KitField,
  FieldDescription,
  FieldError,
  FieldGroup as KitFieldGroup,
  FieldLabel,
  type FieldSize,
} from "../ui/field/field.tsx";
import { cn } from "../../lib/cn.ts";

// Kit spacing (label to control 8, control to hint 8, field to field 28). The kit's text-sm and
// text-muted-foreground are replaced by TYPE `meta`, which is the kit's `text-xs` (12/16).
const LABEL = "text-xs text-foreground";
const HINT = "text-xs";

export interface FieldProps {
  label?: ReactNode;
  hint?: ReactNode;
  /** The message under the control; also puts the field in its error look. */
  error?: ReactNode;
  disabled?: boolean;
  /** Id of the control inside; ties the label, the hint and the error to it. */
  id: string;
  children: ReactNode;
  className?: string;
  /** `sm`: the compact density of popovers (inside a field 6, field to field 10 in a `FieldGroup size="sm"`). */
  size?: FieldSize;
}

/** The ids a control uses so a screen reader reads its hint and error. */
export function fieldIds(id: string, hint?: ReactNode, error?: ReactNode) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return {
    hintId,
    errorId,
    "aria-describedby": [hintId, errorId].filter(Boolean).join(" ") || undefined,
    "aria-invalid": error ? true : undefined,
  } as const;
}

export function useFieldId(id?: string) {
  const generated = useId();
  return id ?? generated;
}

/** Label, control, hint and error in the kit's spacing. */
export function Field({ label, hint, error, disabled, id, children, className, size }: FieldProps) {
  const ids = fieldIds(id, hint, error);
  return (
    <KitField
      data-invalid={error ? true : undefined}
      data-disabled={disabled ? true : undefined}
      {...(size ? { size } : {})}
      className={className}
    >
      {label ? (
        <FieldLabel htmlFor={id} className={LABEL}>
          {label}
        </FieldLabel>
      ) : null}
      {children}
      {hint ? (
        <FieldDescription id={ids.hintId} className={HINT}>
          {hint}
        </FieldDescription>
      ) : null}
      {error ? (
        <FieldError id={ids.errorId} className={cn(HINT, "text-destructive-strong")}>
          {error}
        </FieldError>
      ) : null}
    </KitField>
  );
}

/** Fields one under the other, 28 px apart. */
export const FieldGroup = KitFieldGroup;

/** Message line shared by the horizontal fields (checkbox, switch, radio). */
export function FieldMessages({
  id,
  hint,
  error,
}: {
  id: string;
  hint?: ReactNode;
  error?: ReactNode;
}) {
  const ids = fieldIds(id, hint, error);
  return (
    <>
      {hint ? (
        <FieldDescription id={ids.hintId} className={HINT}>
          {hint}
        </FieldDescription>
      ) : null}
      {error ? (
        <FieldError id={ids.errorId} className={cn(HINT, "text-destructive-strong")}>
          {error}
        </FieldError>
      ) : null}
    </>
  );
}
