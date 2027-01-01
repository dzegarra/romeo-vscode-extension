import { useRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "../../lib/cn.ts";
import { useControllable } from "../../lib/use-controllable.ts";
import { Button } from "../Button/Button.tsx";
import { Field, fieldIds, useFieldId } from "../Field/Field.tsx";
import { Glyph } from "../icons.tsx";
import { InputGroup, InputGroupAddon, InputGroupInput } from "../ui/input-group/input-group.tsx";
import { RotatingPlaceholder } from "./RotatingPlaceholder.tsx";
import s from "./SearchField.module.css";

export interface SearchFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "defaultValue" | "onChange" | "size" | "placeholder" | "aria-label"
> {
  /** The accessible name; also the placeholder unless one is given. */
  label: string;
  value?: string;
  onValueChange?: (value: string) => void;
  /** One text, or examples of what to type, typed and erased in turn while the field is empty (an empty list: none). */
  placeholder?: string | readonly string[];
  /** `xs` 24 px for toolbars; default is the kit's `sm` 32 px. */
  compact?: boolean;
  /** Hide the visible label (the name stays for assistive tech). */
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  /** Before the clear button: the count and the arrows (`SearchMatches`). */
  end?: ReactNode;
}

/**
 * The one search field: frame, glass, input and clear button on baby-ui `input-group`. Other search
 * boxes are composed from it through `end`, never drawn again.
 */
export function SearchField({
  label,
  value,
  onValueChange,
  placeholder = label,
  compact,
  hideLabel = true,
  hint,
  error,
  end,
  id: idProp,
  className,
  disabled,
  onKeyDown,
  "aria-describedby": describedBy,
  ...rest
}: SearchFieldProps) {
  const [text, setText] = useControllable(value, "", onValueChange);
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useFieldId(idProp);
  const ids = fieldIds(id, hint, error);
  const examples = typeof placeholder === "string" ? undefined : placeholder;
  const control = (
    <InputGroup size="sm" className={cn(s.frame, compact && s.compact, className)}>
      <InputGroupAddon className={s.start}>
        <Glyph name="search" size={16} className={s.glass} />
      </InputGroupAddon>
      <span className={s.field}>
        <InputGroupInput
          autoComplete="off"
          spellCheck={false}
          {...rest}
          ref={inputRef}
          id={id}
          className={s.input}
          type="search"
          aria-label={label}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            [describedBy, ids["aria-describedby"]].filter(Boolean).join(" ") || undefined
          }
          placeholder={typeof placeholder === "string" ? placeholder : undefined}
          disabled={disabled}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            onKeyDown?.(event);
            // A composite that takes Esc itself prevents the default.
            if (event.defaultPrevented || event.nativeEvent.isComposing) return;
            if (event.key !== "Escape" || !text) return;
            event.preventDefault();
            // The first Esc empties the field; the next one reaches what holds it (a popover).
            event.stopPropagation();
            setText("");
          }}
        />
        {examples && text === "" && <RotatingPlaceholder texts={examples} />}
      </span>
      <InputGroupAddon align="inline-end" className={s.end}>
        {end}
        {/* Always there, so the input keeps its width when the button comes. */}
        <span className={s.clear}>
          {text !== "" && !disabled && (
            <Button
              variant="icon"
              compact
              icon="x"
              label="Clear the search (Esc)"
              onClick={() => {
                setText("");
                inputRef.current?.focus();
              }}
            />
          )}
        </span>
      </InputGroupAddon>
    </InputGroup>
  );
  return hideLabel && !hint && !error ? (
    control
  ) : (
    <Field label={hideLabel ? null : label} hint={hint} error={error} disabled={disabled} id={id}>
      {control}
    </Field>
  );
}
