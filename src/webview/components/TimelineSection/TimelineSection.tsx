import type { ReactNode } from "react";
import type { Section } from "../../../core/timeline/types.ts";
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
          <Glyph name={folded ? "chevron-right" : "chevron-down"} size={14} />
          <span>{title}</span>
        </button>
        <span className={s.hint}>{summary}</span>
      </div>
      {folded ? null : children}
    </section>
  );
}
