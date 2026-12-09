import { AnimatePresence, motion } from "motion/react-sync";
import type { ReactNode } from "react";
import type { Section } from "../../../core/timeline/types.ts";
import { FOLD, TRANSITION } from "../../motion.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import s from "./TimelineSection.module.css";

export interface TimelineSectionProps {
  section: Pick<Section, "id" | "title" | "folded" | "summary">;
  onFold?: (id: Section["id"]) => void;
  /** The rows of the section; none draws only the header with its summary. */
  children?: ReactNode;
}

const TONE: Record<Section["id"], string | undefined> = {
  inProgress: s.prog,
  done: s.done,
  waiting: undefined,
  reviewed: undefined,
};

export function TimelineSection({ section, onFold, children }: TimelineSectionProps) {
  const { id, title, folded, summary } = section;
  return (
    <section aria-label={title}>
      <div className={cx(s.head, TONE[id])}>
        <button
          type="button"
          className={s.toggle}
          aria-expanded={!folded}
          onClick={() => onFold?.(id)}
        >
          <motion.span
            className={s.chev}
            aria-hidden="true"
            initial={false}
            animate={{ rotate: folded ? 0 : 90 }}
            transition={TRANSITION}
          >
            <Glyph name="chevron-right" size={14} />
          </motion.span>
          <span>{title}</span>
        </button>
        <span className={s.hint}>{summary}</span>
      </div>
      <AnimatePresence presenceAffectsLayout={false} initial={false}>
        {folded ? null : (
          <motion.div
            key="rows"
            {...FOLD}
            // clip, not hidden: a scroll container would break the sticky labels.
            style={{ overflow: "clip", overflowClipMargin: 4 }}
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
