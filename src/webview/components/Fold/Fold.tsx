import { AnimatePresence, motion, useReducedMotion } from "motion/react-sync";
import { type ReactNode, type Ref, useRef } from "react";
import { CARD_FOLD, CARD_FOLD_INSTANT, CARD_FOLD_REDUCED, FOLD } from "../../motion.tsx";
import s from "./Fold.module.css";

const TAGS = { div: motion.div, ul: motion.ul } as const;

export interface FoldProps {
  open: boolean;
  as?: keyof typeof TAGS;
  className?: string;
  /** Under reduced motion it opens and closes at once instead of fading briefly. */
  instantWhenReduced?: boolean;
  /**
   * Closes with the height and the fade at once (`FOLD`), not the fade first: a fold that closes
   * while a sibling opens (one open at a time) then moves with it, and the list never grows first.
   */
  together?: boolean;
  children: ReactNode;
}

/**
 * A part of a card or box that opens to its natural height and folds back, and is just there while
 * open. It clips its content only while it moves (a hover card or a focus ring of what is inside
 * must not be cut when it rests). Nothing animates on the first draw or when the same view is
 * posted again: only a real toggle does. Reduced motion: a short fade, or nothing at all
 * with `instantWhenReduced`.
 */
export function Fold({
  open,
  as = "div",
  className,
  instantWhenReduced = false,
  together = false,
  children,
}: FoldProps) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion() ?? false;
  const Tag = TAGS[as] as typeof motion.div;
  const motionProps = reduce
    ? instantWhenReduced
      ? CARD_FOLD_INSTANT
      : CARD_FOLD_REDUCED
    : together
      ? FOLD
      : CARD_FOLD;
  return (
    <AnimatePresence presenceAffectsLayout={false} initial={false}>
      {open ? (
        <Tag
          key="fold"
          ref={ref as Ref<HTMLDivElement>}
          className={[s.fold, className].filter(Boolean).join(" ")}
          data-fold=""
          {...motionProps}
          onAnimationStart={() => ref.current?.style.setProperty("overflow", "hidden")}
          onAnimationComplete={() => ref.current?.style.removeProperty("overflow")}
        >
          {children}
        </Tag>
      ) : null}
    </AnimatePresence>
  );
}
