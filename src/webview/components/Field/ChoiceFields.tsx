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

export interface CheckboxFieldProps extends Omit<Common, "label"> {
  label: ReactNode;
  /** Tooltip of the row (a node label only). */
  title?: string;
  checked?: boolean;
  indeterminate?: boolean;
  name?: string;
  onCheckedChange?: (checked: boolean) => void;
}

/**
 * A 16 px checkbox with its label and hint (baby-ui `checkbox`). A text label uses the kit's own
 * label. Any other node is a row's content: the field is then one `<label>` (give it a `className`
 * for the row's layout) holding the box and the node, so a click anywhere in the row ticks it.
 */
export function CheckboxField({
  error,
  hint,
  label,
  className,
  title,
  ...rest
}: CheckboxFieldProps) {
  const id = useFieldId();
  if (typeof label !== "string") {
    return (
      <label className={className} title={title} data-invalid={error ? true : undefined}>
        <KitCheckbox {...rest} />
        {label}
        {error ? <FieldMessages id={id} error={error} /> : null}
      </label>
    );
  }
  return (
    <div className="flex flex-col gap-2" data-invalid={error ? true : undefined}>
      <KitCheckbox {...rest} label={label} className={className} description={hint} />
      {error ? <FieldMessages id={id} error={error} /> : null}
    </div>
  );
}

export interface SwitchFieldProps extends Common {
  /** `sm`: label to hint 6 (a popover), under a `FieldGroup size="sm"`. */
  size?: "default" | "sm";
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}

/** A 20 x 36 switch with its label (baby-ui `switch`); the hint and error sit under it. */
export function SwitchField({ error, hint, size = "default", ...rest }: SwitchFieldProps) {
  const id = useFieldId();
  return (
    <div
      className={size === "sm" ? "flex flex-col gap-1.5" : "flex flex-col gap-2"}
      data-invalid={error ? true : undefined}
    >
      <KitSwitch {...rest} />
      <FieldMessages id={id} hint={hint} error={error} />
    </div>
  );
}

export interface RadioOption {
  value: string;
  /** Text, or a node for a rich option (a title with a sub line, a link). */
  label: ReactNode;
  hint?: string;
  disabled?: boolean;
}

export interface RadioFieldProps {
  /** The group's name, as a label above the options. */
  label: string;
  /** The name stays for assistive tech; a heading around the group already shows it. */
  hideLabel?: boolean;
  /** `row` puts the options side by side, `cards` in a grid of tiles. */
  layout?: "column" | "row" | "cards";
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
  hideLabel,
  layout = "column",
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
    <Field label={hideLabel ? null : label} hint={hint} error={error} disabled={disabled} id={id}>
      <KitRadioGroup
        orientation={layout === "row" ? "horizontal" : layout === "cards" ? "grid" : "vertical"}
        variant={layout === "cards" ? "card" : "default"}
        size={layout === "cards" ? "sm" : "default"}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        name={name}
        aria-label={label}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={className}
      >
        {options.map((o) => (
          <RadioGroupItem key={o.value} value={o.value} description={o.hint} disabled={o.disabled}>
            {typeof o.label === "string" ? <span className="block">{o.label}</span> : o.label}
          </RadioGroupItem>
        ))}
      </KitRadioGroup>
    </Field>
  );
}
