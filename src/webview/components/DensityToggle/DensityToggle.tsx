import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import s from "./DensityToggle.module.css";

export type Density = "normal" | "compact";

export interface DensityToggleProps {
  value: Density;
  onChange?: (value: Density) => void;
}

/**
 * Compact cards on or off (010 story 4.8): one icon toggle button, pressed when the cards are
 * compact. It takes the room of the funnel beside it.
 */
export function DensityToggle({ value, onChange }: DensityToggleProps) {
  const compact = value === "compact";
  return (
    <button
      type="button"
      className={cx(s.root, compact && s.on)}
      aria-pressed={compact}
      aria-label="Compact cards"
      title={compact ? "Compact cards: on" : "Compact cards: off"}
      onClick={() => onChange?.(compact ? "normal" : "compact")}
    >
      <Glyph name="list-collapse" size={14} />
    </button>
  );
}
