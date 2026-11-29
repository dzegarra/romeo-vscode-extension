import { useRef, type KeyboardEvent } from "react";
import { cx } from "../cx.ts";
import { Glyph, type GlyphName } from "../icons.tsx";
import s from "./ScopeToggle.module.css";

export type ScopeValue = "mine" | "team";

export interface ScopeToggleProps {
  value: ScopeValue;
  onChange?: (value: ScopeValue) => void;
  /** Not connected: both values are drawn dim and nothing changes. */
  disabled?: boolean;
  /** The reason, as the tooltip of the disabled group. */
  disabledReason?: string;
}

const OPTIONS: readonly { value: ScopeValue; label: string; icon: GlyphName }[] = [
  { value: "mine", label: "Mine", icon: "user" },
  { value: "team", label: "Whole team", icon: "users" },
];

/**
 * Whose work a view draws (015 FR-001): the old Segment with two values, on the look of
 * `DensityToggle`. A radio group: one tab stop, the arrows move and choose.
 */
export function ScopeToggle({ value, onChange, disabled, disabledReason }: ScopeToggleProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (e: KeyboardEvent, from: number) => {
    const step =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? -1
          : 0;
    if (!step || disabled) return;
    e.preventDefault();
    const to = (from + step + OPTIONS.length) % OPTIONS.length;
    refs.current[to]?.focus();
    const next = OPTIONS[to];
    if (next && next.value !== value) onChange?.(next.value);
  };
  return (
    <div
      className={cx(s.root, disabled && s.disabled)}
      role="radiogroup"
      aria-label="Whose work"
      aria-disabled={disabled || undefined}
      title={disabled ? disabledReason : undefined}
    >
      {OPTIONS.map((o, i) => (
        <button
          key={o.value}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          tabIndex={o.value === value ? 0 : -1}
          disabled={disabled}
          className={cx(s.option, o.value === value && s.on)}
          onClick={() => o.value !== value && onChange?.(o.value)}
          onKeyDown={(e) => move(e, i)}
        >
          <Glyph name={o.icon} size={14} className={s.icon} />
          {o.label}
        </button>
      ))}
    </div>
  );
}
