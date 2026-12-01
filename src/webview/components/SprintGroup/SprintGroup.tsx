import { AnimatePresence, motion } from "motion/react";
import { Children, type ReactNode } from "react";
import { FOLD } from "../../motion.tsx";
import {
  SprintGroupHeader,
  type SprintGroupHeaderProps,
} from "../SprintGroupHeader/SprintGroupHeader.tsx";
import s from "./SprintGroup.module.css";

export interface SprintGroupProps extends SprintGroupHeaderProps {
  /** The open cards, in progress first, then the ClosedRow at the end. */
  children?: ReactNode;
}

/** A sprint (tree level 1): its header, then its cards directly (no state sections); an empty sprint says so and stays visible. */
export function SprintGroup({ children, ...header }: SprintGroupProps) {
  const empty = Children.toArray(children).length === 0;
  return (
    <li
      className={s.root}
      role="treeitem"
      aria-level={1}
      aria-expanded={!header.collapsed}
      tabIndex={-1}
      aria-label={header.title}
    >
      <SprintGroupHeader {...header} />
      <AnimatePresence initial={false}>
        {header.collapsed ? null : (
          <motion.div key="body" {...FOLD} style={{ overflow: "clip", overflowClipMargin: 4 }}>
            {empty ? (
              <div className={s.empty}>Nothing assigned to you in this sprint.</div>
            ) : (
              <ul className={s.list} role="group">
                {children}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}
