import { MotionConfig, MotionGlobalConfig, type Transition } from "motion/react";
import type { ReactNode } from "react";

// The motion of every view (Motion, `motion/react`, 004/FR-021): shared timings and presets, and
// the root each page is wrapped in. With reduced motion (the OS setting) Motion keeps only
// opacity and colour changes. Motion writes its styles through element.style, which the strict
// CSP of the webviews allows.

/** Durations in seconds (Motion's unit): a hover or a popover, a fold or a list, a card moving. */
export const DURATION = { fast: 0.15, medium: 0.2, slow: 0.28 } as const;

/** Quick start, soft landing: the ease of the design system (`cubic-bezier(.2,.8,.2,1)`). */
export const EASE = [0.2, 0.8, 0.2, 1] as const;

export const TRANSITION: Transition = { duration: DURATION.medium, ease: EASE };

/** A fold that opens to its natural height and closes to nothing (inside `AnimatePresence`). */
export const FOLD = {
  initial: { height: 0, opacity: 0 },
  animate: { height: "auto", opacity: 1 },
  exit: { height: 0, opacity: 0 },
  transition: TRANSITION,
} as const;

/** An item entering or leaving a list: fades, 4 px from above (in), 8 px to the right (out). */
export const ITEM = {
  initial: { opacity: 0, y: -4 },
  animate: { opacity: 1, y: 0, x: 0 },
  exit: { opacity: 0, x: 8, transition: { duration: 0.18, ease: EASE } },
  transition: TRANSITION,
} as const;

/** Tests and screenshots never catch a frame in the middle of an animation. */
export function skipMotion(): void {
  MotionGlobalConfig.skipAnimations = true;
}

/** The root of a page: the default transition, and reduced motion as the user asks for it. */
export function MotionRoot({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={TRANSITION}>
      {children}
    </MotionConfig>
  );
}
