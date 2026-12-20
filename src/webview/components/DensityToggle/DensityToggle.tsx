import { Button } from "../Button/Button.tsx";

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
    <Button
      variant="icon"
      compact
      icon="list-collapse"
      label="Compact cards"
      pressed={compact}
      onClick={() => onChange?.(compact ? "normal" : "compact")}
    />
  );
}
