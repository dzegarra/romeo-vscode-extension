import { AnimatePresence, motion } from "motion/react";
import { Children, type ReactNode } from "react";
import { FOLD } from "../../motion.tsx";
import { RingSvg } from "../StateMarker/StateMarker.tsx";
import { SECTION_LABELS, type SectionCategory } from "./sections.ts";

export { SECTION_LABELS, SECTION_ORDER, type SectionCategory } from "./sections.ts";
import s from "./StatusSection.module.css";

export interface StatusSectionProps {
  category: SectionCategory;
  count: number;
  expanded?: boolean;
  /** The cards of this category (level 3), in backlog order. */
  children?: ReactNode;
  onToggle?: () => void;
}

export function StatusSection({
  category,
  count,
  expanded = true,
  children,
  onToggle,
}: StatusSectionProps) {
  const label = SECTION_LABELS[category];
  return (
    <motion.li
      {...FOLD}
      style={{ overflow: "clip", overflowClipMargin: 4 }}
      className={s.root}
      role="treeitem"
      aria-level={2}
      aria-expanded={expanded}
      tabIndex={-1}
      aria-label={`${label}, ${count}`}
    >
      <div className={s.head} data-toggle="" onClick={onToggle}>
        <span className={s.ring} aria-hidden="true">
          <RingSvg category={category} />
        </span>
        <span>{label}</span>
        <span className={s.count}>{count}</span>
        <span className={s.rule} />
      </div>
      <AnimatePresence initial={false}>
        {expanded && Children.toArray(children).length > 0 ? (
          <motion.ul
            key="list"
            className={s.list}
            role="group"
            {...FOLD}
            style={{ overflow: "hidden" }}
          >
            <AnimatePresence initial={false}>{children}</AnimatePresence>
          </motion.ul>
        ) : null}
      </AnimatePresence>
    </motion.li>
  );
}
