import type { ReactNode } from "react";
import { Chip } from "../Chip/Chip.tsx";
import { Glyph, type GlyphName } from "../icons.tsx";

/** What a chip carries before its label: the marker its cards use. */
export type FilterChipMarker =
  | { kind: "dot" | "swatch"; hollow?: boolean }
  | { glyph: GlyphName }
  | { node: ReactNode };

export interface FilterChipProps {
  label: string;
  /** The value is hidden from the list: grey and dashed. */
  hidden: boolean;
  /** The colour of the chip (a process colour `#rrggbb`, or a colour token); default muted. */
  color?: string;
  marker?: FilterChipMarker;
  /** The cards that have this value. */
  count?: number;
  focused?: boolean;
  onToggle?: () => void;
}

/** One value of a filter: shown or hidden. A toggle Chip that says which (FR-014). */
export function FilterChip({
  label,
  hidden,
  color,
  marker,
  count,
  focused,
  onToggle,
}: FilterChipProps) {
  const cards = count === undefined ? "" : `, ${count} ${count === 1 ? "card" : "cards"}`;
  const lead =
    marker && "glyph" in marker ? (
      <Glyph name={marker.glyph} size={11} className="text-(--tone)" />
    ) : marker && "node" in marker ? (
      marker.node
    ) : marker && marker.kind === "swatch" ? (
      <span
        aria-hidden="true"
        className={
          marker.hollow
            ? "size-2 rounded-xs border border-fg-muted"
            : "size-2 rounded-xs bg-(--tone)"
        }
      />
    ) : undefined;
  return (
    <Chip
      label={label}
      off={hidden}
      pressed={!hidden}
      aria-label={`${label}${cards}, ${hidden ? "hidden" : "shown"}`}
      onClick={onToggle ?? (() => {})}
      {...(color ? { color } : {})}
      {...(marker && "kind" in marker && marker.kind === "dot" && !marker.hollow
        ? { dot: true }
        : {})}
      {...(lead ? { lead } : {})}
      {...(marker && "kind" in marker && marker.kind === "dot" && marker.hollow
        ? {
            lead: (
              <span aria-hidden="true" className="size-2 rounded-full border border-fg-muted" />
            ),
          }
        : {})}
      {...(count === undefined ? {} : { count })}
      {...(focused ? { focused } : {})}
    />
  );
}
