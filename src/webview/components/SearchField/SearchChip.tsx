import type { ReactNode } from "react";
import { Badge } from "../Badge/Badge.tsx";
import { Glyph, type GlyphName } from "../icons.tsx";
import s from "./SearchField.module.css";

export interface SearchChipProps {
  icon?: GlyphName | undefined;
  /** The whole text, for when the box is too narrow to show it. */
  title?: string;
  children: ReactNode;
}

/** What the search is limited to, inside a `SearchField` (`start`). */
export function SearchChip({ icon, title, children }: SearchChipProps) {
  return (
    <Badge tone="accent" size="sm" className={s.chip} title={title}>
      {icon && <Glyph name={icon} size={12} className={s.chipIcon} />}
      <span>{children}</span>
    </Badge>
  );
}
