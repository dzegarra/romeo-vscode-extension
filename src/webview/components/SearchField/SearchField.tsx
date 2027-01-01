import { useRef, type InputHTMLAttributes, type ReactNode, type RefObject } from "react";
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
  /** In place of the glass: a composite's own controls. They give way once the text has no room left. */
  start?: ReactNode;
  /** Before the clear button: the count and the arrows (`SearchMatches`). */
  end?: ReactNode;
  /** A composite's own clear button, which ends more than the text. It takes no room while not `shown`. */
  clear?: { label: string; shown: boolean; onClear: () => void };
  inputRef?: RefObject<HTMLInputElement | null> | undefined;
  /** The room of the text, for a composite that measures it. */
  fieldRef?: RefObject<HTMLSpanElement | null>;
}

/**
 * The one search field: frame, glass, input and clear button on baby-ui `input-group`. Other search
 * boxes are composed from it through `start`, `end` and `clear`, never drawn again.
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
  start,
  end,
  clear,
  inputRef: inputRefProp,
  fieldRef,
  id: idProp,
  className,
  disabled,
  onKeyDown,
  "aria-describedby": describedBy,
  ...rest
}: SearchFieldProps) {
  const [text, setText] = useControllable(value, "", onValueChange);
  const ownInput = useRef<HTMLInputElement>(null);
  const inputRef = inputRefProp ?? ownInput;
  const id = useFieldId(idProp);
  const ids = fieldIds(id, hint, error);
  const examples = typeof placeholder === "string" ? undefined : placeholder;
  const clearButton = (clear ? clear.shown : text !== "") && !disabled && (
    <Button
      variant="icon"
      compact
      icon="x"
      label={clear?.label ?? "Clear the search (Esc)"}
      onClick={() => {
        if (clear) clear.onClear();
        else setText("");
        inputRef.current?.focus();
      }}
    />
  );
  const control = (
    <InputGroup size="sm" className={cn(s.frame, compact && s.compact, className)}>
      <InputGroupAddon className={cn(s.start, start !== undefined && s.slot)}>
        {start ?? <Glyph name="search" size={16} className={s.glass} />}
      </InputGroupAddon>
      <span ref={fieldRef} className={s.field}>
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
        {clear ? clearButton : <span className={s.clear}>{clearButton}</span>}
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
