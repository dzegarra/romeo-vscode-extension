import { filterText, type PropertyValues } from "../../../core/find/filterValues.ts";
import type { Filter, PropertyId } from "../../../core/find/filters.ts";
import type { FindBadge } from "../../../core/find/query.ts";
import { badgeName } from "./BadgeMark.tsx";
import type { FilterProperty } from "./BoardFilter.tsx";
import s from "./BoardFilter.module.css";

/** The rows that name a property's values; badges are named as they are drawn. */
export function labelled(property: PropertyId, { rows }: PropertyValues): PropertyValues["rows"] {
  return property === "badges"
    ? rows.map((row) => ({ ...row, label: badgeName(row.key as FindBadge) }))
    : rows;
}

/**
 * The button's tooltip (062/FR-017): a line per filter applied, the name and its values in two columns. Drawn only
 * while the tooltip is open, so that the values are worked out then.
 */
export function FilterTip({
  lines,
  values,
}: {
  lines: readonly { property: FilterProperty; filter: Filter }[];
  values: (property: PropertyId) => PropertyValues;
}) {
  return (
    <dl className={s.tip}>
      {lines.map(({ property: { id, name, kind }, filter }) => {
        const text = filterText(kind, filter, labelled(id, values(id)));
        return (
          text && (
            <div key={id} className={s.tipLine}>
              <dt>{name}</dt>
              <dd>
                <i>{text.text}</i>
                {text.more > 0 && <u>+{text.more}</u>}
              </dd>
            </div>
          )
        );
      })}
    </dl>
  );
}
