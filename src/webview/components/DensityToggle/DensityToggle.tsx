import { Button } from "../Button/Button.tsx";

export type Density = "normal" | "compact";

export interface DensityToggleProps {
  value: Density;
  onChange?: ((value: Density) => void) | undefined;
  /** What it makes compact, in its name. */
  label?: string;
}

/**
 * Compact cards on or off (010 story 4.8): one icon toggle button, pressed when the cards are
 * compact. It takes the room of the funnel beside it.
 */
export function DensityToggle({ value, onChange, label = "Compact cards" }: DensityToggleProps) {
  const compact = value === "compact";
  return (
    <Button
      variant="icon"
      compact
      icon="list-collapse"
      label={label}
      pressed={compact}
      onClick={() => onChange?.(compact ? "normal" : "compact")}
    />
  );
}
