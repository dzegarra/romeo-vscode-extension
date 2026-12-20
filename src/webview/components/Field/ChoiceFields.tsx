import type { ReactNode } from "react";
import { Checkbox as KitCheckbox } from "../ui/checkbox/checkbox.tsx";
import { RadioGroup as KitRadioGroup, RadioGroupItem } from "../ui/radio-group/radio-group.tsx";
import { Switch as KitSwitch } from "../ui/switch/switch.tsx";
import { Field, FieldMessages, useFieldId } from "./Field.tsx";

interface Common {
  label: string;
  hint?: string;
  error?: ReactNode;
  disabled?: boolean;
  className?: string;
}

export interface CheckboxFieldProps extends Common {
  checked?: boolean;
  indeterminate?: boolean;
  name?: string;
  onCheckedChange?: (checked: boolean) => void;
}

/** A 16 px checkbox with its label and hint (baby-ui `checkbox`). */
export function CheckboxField({ error, hint, ...rest }: CheckboxFieldProps) {
  const id = useFieldId();
  return (
    <div className="flex flex-col gap-2" data-invalid={error ? true : undefined}>
      <KitCheckbox {...rest} description={hint} />
      {error ? <FieldMessages id={id} error={error} /> : null}
    </div>
  );
}

export interface SwitchFieldProps extends Common {
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}

/** A 20 x 36 switch with its label (baby-ui `switch`); the hint and error sit under it. */
export function SwitchField({ error, hint, ...rest }: SwitchFieldProps) {
  const id = useFieldId();
  return (
    <div className="flex flex-col gap-2" data-invalid={error ? true : undefined}>
      <KitSwitch {...rest} />
      <FieldMessages id={id} hint={hint} error={error} />
    </div>
  );
}

export interface RadioOption {
  value: string;
  label: string;
  hint?: string;
  disabled?: boolean;
}

export interface RadioFieldProps {
  /** The group's name, as a label above the options. */
  label: string;
  options: readonly RadioOption[];
  value?: string;
  onValueChange?: (value: string) => void;
  hint?: ReactNode;
  error?: ReactNode;
  disabled?: boolean;
  name?: string;
  className?: string;
}

/** A group of 16 px radios (baby-ui `radio-group`) under one label. */
export function RadioField({
  label,
  options,
  value,
  onValueChange,
  hint,
  error,
  disabled,
  name,
  className,
}: RadioFieldProps) {
  const id = useFieldId();
  return (
    <Field label={label} hint={hint} error={error} disabled={disabled} id={id}>
      <KitRadioGroup
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        name={name}
        aria-label={label}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={className}
      >
        {options.map((o) => (
          <RadioGroupItem
            key={o.value}
            value={o.value}
            label={o.label}
            description={o.hint}
            disabled={o.disabled}
          />
        ))}
      </KitRadioGroup>
    </Field>
  );
}
