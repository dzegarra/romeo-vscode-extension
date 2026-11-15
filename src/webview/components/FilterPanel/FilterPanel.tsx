import { AnimatePresence, motion } from "motion/react";
import { useId } from "react";
import { FOLD } from "../../motion.tsx";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { FilterChip } from "../FilterChip/FilterChip.tsx";
import { Glyph } from "../icons.tsx";
import s from "./FilterPanel.module.css";

export type FilterGroupId = "type" | "category" | "prStatus";

export interface FilterGroup {
  id: FilterGroupId;
  title: string;
  values: { value: string; label: string; hidden: boolean; color?: string }[];
}

export interface FilterPanelProps {
  open: boolean;
  /** Only the values some card has (FR-020). An empty group is not drawn. */
  groups: FilterGroup[];
  /** Hidden values that some card has: the funnel's badge (FR-009). */
  hiddenInUse: number;
  onToggleOpen?: () => void;
  onToggleValue?: (group: FilterGroupId, value: string) => void;
  /** Clears every filter and the search. */
  onShowAll?: () => void;
  /** Puts back the default filters (nothing hidden); the search stays. */
  onReset?: () => void;
}

/** The funnel button of the Work tab and, when open, its filters (010 story 4). */
export function FilterPanel(p: FilterPanelProps) {
  const panel = useId();
  const groups = p.groups.filter((g) => g.values.length > 0);
  const badge = p.hiddenInUse > 0 ? p.hiddenInUse : undefined;
  return (
    <div className={s.root}>
      <button
        type="button"
        className={cx(s.funnel, p.open && s.open, badge !== undefined && s.active)}
        aria-expanded={p.open}
        aria-controls={panel}
        aria-label={
          badge === undefined
            ? "Filters"
            : `Filters, ${badge} ${badge === 1 ? "value" : "values"} hidden`
        }
        title="Filters"
        onClick={p.onToggleOpen}
      >
        <Glyph name="filter" size={14} />
        {badge === undefined ? null : (
          <span className={s.badge} aria-hidden="true">
            {badge}
          </span>
        )}
      </button>
      <AnimatePresence initial={false}>
        {p.open ? (
          <motion.div
            key="panel"
            id={panel}
            role="group"
            aria-label="Filters"
            className={s.panel}
            {...FOLD}
            style={{ overflow: "hidden" }}
          >
            <div className={s.inner}>
              {groups.map((g) => (
                <div key={g.id} className={s.group} role="group" aria-label={g.title}>
                  <span className={s.title}>{g.title}</span>
                  <div className={s.chips}>
                    {g.values.map((v) => (
                      <FilterChip
                        key={v.value}
                        label={v.label}
                        hidden={v.hidden}
                        {...(v.color ? { color: v.color } : {})}
                        onToggle={() => p.onToggleValue?.(g.id, v.value)}
                      />
                    ))}
                  </div>
                </div>
              ))}
              <div className={s.footer}>
                <span className={s.summary}>
                  {badge === undefined
                    ? "Nothing hidden"
                    : `${badge} ${badge === 1 ? "value" : "values"} hidden`}
                </span>
                <Button variant="ghost" onClick={p.onReset}>
                  Reset to default
                </Button>
                <Button variant="secondary" onClick={p.onShowAll}>
                  Show all
                </Button>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
