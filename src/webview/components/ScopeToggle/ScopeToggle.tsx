import { Segments } from "../Button/Segments.tsx";
import type { GlyphName } from "../icons.tsx";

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

/** Whose work a view draws (015 FR-001): two segments, one selected; the arrows move focus. */
export function ScopeToggle({ value, onChange, disabled, disabledReason }: ScopeToggleProps) {
  return (
    <span className="inline-flex" title={disabled ? disabledReason : undefined}>
      <Segments
        label="Whose work"
        compact
        value={value}
        disabled={disabled}
        options={[...OPTIONS]}
        onChange={(next) => onChange?.(next)}
      />
    </span>
  );
}
