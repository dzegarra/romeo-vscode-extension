import { AnimatePresence, motion } from "motion/react-sync";
import { Children, type ReactNode } from "react";
import { FOLD } from "../../motion.tsx";
import { Glyph } from "../icons.tsx";
import s from "./ClosedRow.module.css";

export interface ClosedRowProps {
  count: number;
  expanded?: boolean;
  /** The closed cards (level 3), shown when expanded. */
  children?: ReactNode;
  onToggle?: () => void;
}

/** "3 closed": the fold that keeps finished work out of the way (004/FR-007). */
export function ClosedRow({ count, expanded = false, children, onToggle }: ClosedRowProps) {
  return (
    <motion.li
      {...FOLD}
      style={{ overflow: "clip", overflowClipMargin: 4 }}
      className={s.root}
      role="treeitem"
      aria-level={2}
      aria-expanded={expanded}
      tabIndex={-1}
      aria-label={`${count} closed items`}
    >
      <div className={s.row} data-toggle="" onClick={onToggle}>
        <Glyph name={expanded ? "chevron-down" : "chevron-right"} size={14} />
        <Glyph name="check" size={14} className={s.check} />
        <span>{count} closed</span>
      </div>
      <AnimatePresence presenceAffectsLayout={false} initial={false}>
        {expanded && Children.toArray(children).length > 0 ? (
          <motion.ul
            key="list"
            className={s.fold}
            role="group"
            {...FOLD}
            style={{ overflow: "hidden" }}
          >
            <AnimatePresence presenceAffectsLayout={false} initial={false}>
              {children}
            </AnimatePresence>
          </motion.ul>
        ) : null}
      </AnimatePresence>
    </motion.li>
  );
}
