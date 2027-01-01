import { filterText, type PropertyValues } from "../../../core/find/filterValues.ts";
import type { Filter, PropertyId } from "../../../core/find/filters.ts";
import type { FindBadge } from "../../../core/find/query.ts";
import { BadgeMark, badgeName } from "./BadgeMark.tsx";
import type { FilterProperty } from "./FilterList.tsx";
import s from "./FilterList.module.css";

/** The rows that name a property's values; badges are named as they are drawn. */
export function labelled(property: PropertyId, { rows }: PropertyValues): PropertyValues["rows"] {
  return property === "badges"
    ? rows.map((row) => ({ ...row, label: badgeName(row.key as FindBadge) }))
    : rows;
}

/**
 * The tooltip of what is filtered (062/FR-017): a line per filter applied, the name and all its values in two columns. Drawn only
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
              {id === "badges" ? (
                <dd className={s.badges}>
                  {values(id)
                    .rows.filter((row) => filter.values.includes(row.key))
                    .map(({ key }) => (
                      <BadgeMark key={key} badge={key as FindBadge} />
                    ))}
                </dd>
              ) : (
                <dd>{text.full}</dd>
              )}
            </div>
          )
        );
      })}
    </dl>
  );
}
