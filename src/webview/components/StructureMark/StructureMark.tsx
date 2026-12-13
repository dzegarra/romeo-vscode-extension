import type { MarkKind } from "../../../core/structure/model.ts";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import s from "./StructureMark.module.css";

export interface StructureMarkProps {
  /** The marks of one team on one row (a cell draws them as one mark). */
  kinds: readonly MarkKind[];
  /** The accessible name: what the mark says in words (the cell's tooltip says the same). */
  label: string;
  /** The last inherited cell of a rail: the rail stops here instead of going on down. */
  end?: boolean;
}

/**
 * The mark of one team on one row of the structure matrix (049). A filled pill: the team chose this
 * node (follows the sprint, owns the area). Solid with "Current": its current sprint. A dashed pill
 * on a rail: covered through a parent owned with sub-areas. Layers = backlog iteration, inbox =
 * default (where new items go), inside the pill or alone. The colour is the column's `--tc`.
 */
export function StructureMark({ kinds, label, end }: StructureMarkProps) {
  const has = (k: MarkKind) => kinds.includes(k);
  const owned = has("ownsWithChildren") || has("ownsOnly");
  const inherited = has("inherited");
  const current = has("current");
  const pill = has("selected") || current || owned || inherited;
  const icons = (
    <>
      {has("backlog") && <Glyph name="layers" size={12} />}
      {has("default") && <Glyph name="inbox" size={12} />}
    </>
  );
  if (!pill) {
    return (
      <span className={s.icons} role="img" aria-label={label}>
        {icons}
      </span>
    );
  }
  return (
    <span
      role="img"
      aria-label={label}
      className={cx(
        s.pill,
        current && s.current,
        inherited && !owned && s.inherited,
        end && (has("ownsWithChildren") || (inherited && !owned)) && s.end,
        has("ownsWithChildren") && s.down,
        has("ownsWithChildren") && inherited && s.ownedIn,
      )}
    >
      {current && "Current"}
      {icons}
    </span>
  );
}
