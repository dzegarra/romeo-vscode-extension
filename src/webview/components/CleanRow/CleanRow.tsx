import { motion } from "motion/react-sync";
import { FOLD } from "../../motion.tsx";
import { Glyph } from "../icons.tsx";
import s from "./CleanRow.module.css";

export interface CleanRowProps {
  /** Branches that can be deleted (007 story 4): completed PR, no active PR, not the default. */
  count: number;
  focused?: boolean;
  /** Opens 007's clean-up command. */
  onOpen?: () => void;
}

export const cleanText = (count: number): string =>
  count === 1 ? "1 branch can go" : `${count} branches can go`;

/** The last row of the queue: one row for every branch that can be deleted (010 story 2.5). */
export function CleanRow({ count, focused, onOpen }: CleanRowProps) {
  return (
    <motion.li
      {...FOLD}
      style={{ overflow: "hidden" }}
      className={s.root}
      data-verb="clean"
      role="treeitem"
      aria-level={1}
      tabIndex={focused ? 0 : -1}
      aria-label={`Clean up, ${cleanText(count)}`}
    >
      <div className={s.row} data-toggle="" onClick={onOpen}>
        <Glyph name="git-branch-minus" size={14} className={s.icon} />
        <span className={s.text}>{cleanText(count)}</span>
        <span className={s.action}>
          Clean up
          <Glyph name="chevron-right" size={12} />
        </span>
      </div>
    </motion.li>
  );
}
