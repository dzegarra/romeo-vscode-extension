import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group/toggle-group.tsx";
import { cn } from "../../lib/cn.ts";
import { Glyph, type GlyphName } from "../icons.tsx";

export interface SegmentOption<V extends string = string> {
  value: V;
  label: string;
  icon?: GlyphName;
  title?: string;
  disabled?: boolean;
}

interface Common<V extends string> {
  /** The accessible name of the group. */
  label: string;
  options: SegmentOption<V>[];
  /** The compact size (24 px); the default is 32 px. */
  compact?: boolean;
  disabled?: boolean;
}
export type SegmentsProps<V extends string = string> =
  | (Common<V> & { multiple?: false; value: V; onChange: (value: V) => void })
  | (Common<V> & { multiple: true; value: V[]; onChange: (value: V[]) => void });

// On: the blue tint of the approved toggles (as `ON` in Button.tsx), over the kit's own pressed look.
const ON =
  "data-[pressed]:bg-accent-soft data-[pressed]:text-foreground data-[pressed]:shadow-[inset_0_0_0_1px_var(--color-accent-line)]";

/** A row of toggle segments: one selected (default) or several (`multiple`). Wraps baby-ui `toggle-group`. */
export function Segments<V extends string = string>(props: SegmentsProps<V>) {
  const { label, options, compact, disabled } = props;
  return (
    <ToggleGroup
      label={label}
      variant="outline"
      size="sm"
      type={props.multiple ? "multiple" : "single"}
      value={props.value}
      disabled={disabled}
      className={cn("border border-border", compact && "h-6 rounded-md p-px")}
      onKeyDown={(e) => {
        // One selected: the arrows move the focus and the choice together, wrapping, as radios do (015 FR-001).
        if (props.multiple || !/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return;
        const buttons = [...e.currentTarget.querySelectorAll<HTMLElement>("button")];
        const from = buttons.indexOf(e.target as HTMLElement);
        if (from < 0) return;
        const step = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1;
        for (let i = 1; i < options.length; i++) {
          const at = (from + step * i + options.length * i) % options.length;
          const next = options[at]!;
          if (next.disabled) continue;
          e.preventDefault();
          buttons[at]!.focus();
          if (next.value !== props.value) props.onChange(next.value);
          return;
        }
      }}
      onValueChange={(next) => {
        if (props.multiple) props.onChange(next as V[]);
        else if (next) props.onChange(next as V);
      }}
    >
      {options.map((o) => (
        <ToggleGroupItem
          key={o.value}
          value={o.value}
          title={o.title}
          disabled={o.disabled}
          className={cn(ON, compact && "h-5 px-1.5")}
        >
          {o.icon && <Glyph name={o.icon} size={compact ? 12 : 14} />}
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
