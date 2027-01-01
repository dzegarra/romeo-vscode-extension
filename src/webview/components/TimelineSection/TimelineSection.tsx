import { AnimatePresence, motion } from "motion/react-sync";
import type { ReactNode } from "react";
import type { Section } from "../../../core/timeline/types.ts";
import { FOLD } from "../../motion.tsx";
import s from "./TimelineSection.module.css";
import { GroupHeader } from "../Board/GroupHeader.tsx";

export interface TimelineSectionProps {
  section: Pick<Section, "id" | "title" | "folded" | "summary">;
  onFold?: (id: Section["id"]) => void;
  /** While the page is finding (042/FR-004): the section holds a match; else its header fades. */
  lit?: boolean;
  /** The rows of the section; none draws only the header with its summary. */
  children?: ReactNode;
}

export function TimelineSection({ section, onFold, lit, children }: TimelineSectionProps) {
  const { id, title, folded, summary } = section;
  return (
    <section className={s.section} aria-label={title} data-lit={lit || undefined}>
      <GroupHeader
        title={title}
        count={summary}
        fold={{ open: !folded, onToggle: () => onFold?.(id) }}
      />
      <AnimatePresence presenceAffectsLayout={false} initial={false}>
        {folded ? null : (
          <motion.div key="rows" className={s.rows} {...FOLD}>
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
