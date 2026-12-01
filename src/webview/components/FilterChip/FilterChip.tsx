import type { ReactNode } from "react";
import { cx } from "../cx.ts";
import { Glyph, type GlyphName } from "../icons.tsx";
import s from "./FilterChip.module.css";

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

function Marker({ marker }: { marker: FilterChipMarker }) {
  if ("glyph" in marker) return <Glyph name={marker.glyph} size={11} className={s.mk} />;
  if ("node" in marker) return <>{marker.node}</>;
  return (
    <span
      className={cx(marker.kind === "dot" ? s.dot : s.sw, marker.hollow && s.hollow)}
      aria-hidden="true"
    />
  );
}

/** One value of a filter: shown or hidden. A toggle button that says which (FR-014). */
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
  return (
    <button
      type="button"
      className={cx(s.root, hidden && s.hidden, focused && s.focused)}
      style={color ? { ["--m" as string]: color } : undefined}
      aria-pressed={!hidden}
      aria-label={`${label}${cards}, ${hidden ? "hidden" : "shown"}`}
      onClick={onToggle}
    >
      {marker ? <Marker marker={marker} /> : null}
      <span className={s.label} title={label}>
        {label}
      </span>
      {count === undefined ? null : <span className={s.count}>{count}</span>}
      {hidden ? <Glyph name="eye-off" size={11} className={s.off} /> : null}
    </button>
  );
}
